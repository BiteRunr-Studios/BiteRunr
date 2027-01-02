import { expect, test, mock } from "bun:test";
import { createCtx } from "./guest-fixture";
mock.module("../convex/authHelper", () => ({
  getUserId: async (ctx) => ctx.userId,
  ensureUser: async (ctx) => ctx.userId,
  requireUserIdWithSync: async (ctx) => ctx.userId,
}));
const guests = await import("../convex/guests");
const payments = await import("../convex/guestPayments");
const { markSettledInPerson } = await import("../convex/payments");
const { removeFromOrder } = await import("../convex/orderUsers");
const code = "TEST2345",
  token = "a".repeat(64),
  second = "b".repeat(64),
  receipt = "c".repeat(64);
function order() {
  return createCtx({
    users: [{ _id: "alex", firstName: "Alex", email: "alex@example.test" }],
    orders: [
      {
        _id: "lunch",
        creatorId: "alex",
        name: "Lunch",
        paused: false,
        status: "active",
      },
    ],
    orderUsers: [
      {
        _id: "runner",
        orderId: "lunch",
        userId: "alex",
        amountOwed: 1250n,
        settlementStatus: "unpaid",
      },
    ],
    orderInvites: [
      {
        _id: "invite",
        orderId: "lunch",
        createdBy: "alex",
        code,
        expiresAt: Date.now() + 30000,
        isActive: true,
        maxUses: 2,
        usageCount: 0,
      },
    ],
    orderLocations: [
      { _id: "cafe", orderId: "lunch", name: "Cafe" },
      { _id: "tea", orderId: "lunch", name: "Tea" },
    ],
    guestAccess: [],
    guestCheckouts: [],
    connectedAccounts: [
      {
        userId: "alex",
        stripeAccountId: "acct_sample",
        chargesEnabled: true,
        payoutsEnabled: true,
        onboardingComplete: true,
      },
    ],
  });
}
const join = (ctx, key = token) =>
  guests.join._handler(ctx, { code, token: key, name: "Jo" });
const read = (ctx, key = token) => guests.view._handler(ctx, { token: key });
const submit = (ctx, locations, key = token) =>
  guests.submit._handler(ctx, { locations, token: key });
const draft = [
  { id: "cafe", items: ["Turkey club"] },
  { id: "tea", items: [] },
];

test("a guest can return after an invite closes but sees only their own order", async () => {
  const ctx = order();
  expect(await guests.preview._handler(ctx, { code })).toEqual({
    orderName: "Lunch",
    runner: "Alex",
    locations: ["Cafe", "Tea"],
    code,
  });
  await join(ctx);
  await join(ctx);
  await join(ctx, second);
  expect(ctx.tables.guestAccess).toHaveLength(2);
  expect(JSON.stringify(ctx.tables.guestAccess)).not.toContain(token);
  expect(await guests.preview._handler(ctx, { code })).toBeNull();
  await expect(join(ctx, receipt)).rejects.toThrow();
  await submit(ctx, draft);
  const saved = await read(ctx);
  expect(saved.phase).toBe("waiting");
  expect(saved.locations[0].items[0].text).toBe("Turkey club");
  expect((await read(ctx, second)).locations[0].items).toEqual([]);
  expect(await read(ctx, receipt)).toBeNull();
  await expect(read(ctx, code)).rejects.toThrow();
  ctx.docs.get("lunch").paused = true;
  expect((await read(ctx)).phase).toBe("paused");
  await expect(submit(ctx, draft)).rejects.toThrow();
  ctx.docs.get("lunch").status = "cancelled";
  expect((await read(ctx)).phase).toBe("cancelled");
  ctx.tables.guestAccess[0].expiresAt = 1;
  expect(await read(ctx)).toBeNull();
});

test("expired invites, missing stops, stale edits, foreign IDs and oversized lists fail", async () => {
  const ctx = order();
  ctx.docs.get("invite").expiresAt = 0;
  await expect(join(ctx)).rejects.toThrow();
  ctx.docs.get("invite").expiresAt = Date.now() + 10000;
  await join(ctx);
  for (const locations of [
    [],
    [draft[0], draft[0]],
    [draft[0], { id: "wrong", items: [] }],
    [draft[0], { id: "tea", items: Array(26).fill("tea") }],
    [draft[0], { id: "tea", items: ["a".repeat(201)] }],
  ]) {
    await expect(submit(ctx, locations)).rejects.toThrow();
  }
  expect(ctx.tables.orderItems).toHaveLength(0);
  await submit(ctx, draft);
  ctx.tables.orderItems[0].priceInCents = 500n;
  await expect(submit(ctx, draft)).rejects.toThrow();
  await removeFromOrder._handler(ctx, {
    orderId: "lunch",
    targetUserId: ctx.tables.orderUsers[1].userId,
  });
  expect(await read(ctx)).toBeNull();
  expect(ctx.tables.guestAccess).toHaveLength(0);
  expect(ctx.tables.users).toHaveLength(1);
});

test("only a runner can share an outstanding guest bill, and bill links cannot edit items", async () => {
  const ctx = order();
  await join(ctx);
  const member = ctx.tables.orderUsers[1];
  const share = (orderUserId = member._id) =>
    guests.shareBill._handler(ctx, { orderUserId, token: receipt });
  await expect(share()).rejects.toThrow();
  member.amountOwed = 1250n;
  ctx.userId = "other";
  await expect(share()).rejects.toThrow();
  ctx.userId = "alex";
  await expect(share("runner")).rejects.toThrow();
  await share();
  expect((await read(ctx, receipt)).amount).toBe(1250);
  member.amountOwed = 0n;
  expect((await read(ctx, receipt)).editable).toBe(false);
  await expect(submit(ctx, draft, receipt)).rejects.toThrow();
  member.amountOwed = 1250n;
  await markSettledInPerson._handler(ctx, {
    orderId: "lunch",
    orderUserId: member._id,
  });
  expect((await read(ctx, receipt)).phase).toBe("paid");
  expect((await read(ctx)).paidInPerson).toBe(true);
});

test("checkout is opt-in, blocks live mode, reserves the server total once and reconciles", async () => {
  const ctx = order();
  await join(ctx);
  const member = ctx.tables.orderUsers[1];
  member.amountOwed = 1250n;
  ctx.docs.get("lunch").paused = true;
  const reserve = (expectedTotal = 1390) =>
    payments.reserve._handler(ctx, { token, expectedTotal });
  const settings = {
    GUEST_CHECKOUT: "stripe-test",
    GUEST_WEB_ORIGIN: "https://example.test",
    STRIPE_SECRET_KEY: "sk_test_fixture",
  };
  const before = Object.keys(settings).map((key) => [key, process.env[key]]);
  try {
    delete process.env.GUEST_CHECKOUT;
    await expect(reserve()).rejects.toThrow();
    Object.assign(process.env, settings, {
      STRIPE_SECRET_KEY: "sk_live_fixture",
    });
    expect((await read(ctx)).canPay).toBe(false);
    await expect(reserve()).rejects.toThrow();
    Object.assign(process.env, settings);
    expect((await read(ctx)).fee).toBe(140);
    await expect(reserve(1350)).rejects.toThrow();
    const first = await reserve();
    expect(await reserve()).toBe(first);
    expect(await read(ctx)).toMatchObject({ phase: "pending", canPay: true });
    ctx.docs.get(first).review = "session_mismatch";
    expect((await read(ctx)).canPay).toBe(false);
    delete ctx.docs.get(first).review;
    ctx.docs.get(first).destination = "acct_different_runner";
    expect((await read(ctx)).canPay).toBe(false);
    ctx.docs.get(first).destination = "acct_sample";
    // Simulate an older session that was quoted under the previous pricing.
    ctx.docs.get(first).fee = 100;
    expect((await read(ctx)).fee).toBe(100);
    expect(await reserve(1350)).toBe(first);
    await expect(reserve()).rejects.toThrow();
    await expect(
      markSettledInPerson._handler(ctx, {
        orderId: "lunch",
        orderUserId: member._id,
      }),
    ).rejects.toThrow();
    await payments.record._handler(ctx, { id: first, result: "expired" });
    expect((await read(ctx)).phase).toBe("due");
    const id = await reserve();
    const record = (result, sessionId = "test_session") =>
      payments.record._handler(ctx, { id, result, sessionId });
    await record("open");
    await record("paid", "wrong");
    expect(member.settlementStatus).toBe("claimed");
    await record("paid");
    await record("paid");
    await record("expired");
    expect((await read(ctx)).phase).toBe("paid");
    expect(ctx.tables.stripePayments).toHaveLength(1);
    expect(ctx.tables.stripePayments[0]).toMatchObject({
      amount: 1390,
      platformFee: 140,
    });
    ctx.tables.stripePayments[0].platformFee = 100;
    ctx.tables.stripePayments[0].amount = 1350;
    expect((await read(ctx)).fee).toBe(100);
    await expect(reserve()).rejects.toThrow();
  } finally {
    for (const [key, value] of before)
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
  }
});
