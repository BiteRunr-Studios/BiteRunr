import { expect, mock, test } from "bun:test";
import { createCtx } from "./guest-fixture";

mock.module("../convex/authHelper", () => ({
  getUserId: async (ctx) => ctx.userId,
  ensureUser: async (ctx) => ctx.userId,
  requireUserIdWithSync: async (ctx) => ctx.userId,
}));
const guests = await import("../convex/guests");
const payments = await import("../convex/payments");

function bill() {
  const members = [
    ["alex", "unpaid"],
    ["sam", "claimed"],
    ["jo", "confirmed"],
    ["guest", "unpaid"],
  ];
  return createCtx({
    users: members.map(([id]) => ({
      _id: id,
      firstName: id,
      isGuest: id === "guest",
    })),
    orders: [
      { _id: "lunch", creatorId: "alex", name: "Lunch", status: "completed" },
    ],
    orderUsers: members.map(([userId, settlementStatus]) => ({
      _id: `${userId}-share`,
      userId,
      orderId: "lunch",
      amountOwed: 1250n,
      settlementStatus,
    })),
    guestCheckouts: [],
    guestAccess: [],
  });
}

test("reopening sharing preserves earlier bill links until their own expiry", async () => {
  const ctx = bill();
  const tokens = ["a", "b", "c"].map((letter) => letter.repeat(64));
  for (const token of tokens)
    await guests.shareBill._handler(ctx, { orderUserId: "guest-share", token });
  const view = (token) => guests.view._handler(ctx, { token });
  expect((await view(tokens[0])).phase).toBe("due");
  const first = ctx.tables.guestAccess[0];
  first.expiresAt = 1;
  expect(await view(tokens[0])).toBeNull();
  await guests.expire._handler(ctx, ctx.scheduled[0].payload);
  expect(ctx.tables.guestAccess).toHaveLength(2);
  expect((await view(tokens[2])).phase).toBe("due");
});

test("a runner can remind and record cash for an abandoned native checkout", async () => {
  const ctx = bill();
  const remind = () =>
    payments.nudgeUnsettledMembers._handler(ctx, { orderId: "lunch" });
  const cash = (orderUserId) =>
    payments.markSettledInPerson._handler(ctx, {
      orderId: "lunch",
      orderUserId,
    });
  expect(await remind()).toEqual({ nudgedCount: 1 });
  expect(ctx.scheduled.map((job) => job.payload.userId)).toEqual(["sam"]);
  await cash("sam-share");
  ctx.docs.get("guest-share").settlementStatus = "claimed";
  await expect(cash("guest-share")).rejects.toThrow("still in progress");
  expect(await remind()).toEqual({ nudgedCount: 0 });
});

test("a delayed card failure cannot reopen a settled bill", async () => {
  const ctx = bill();
  await payments.markSettledInPerson._handler(ctx, {
    orderId: "lunch",
    orderUserId: "sam-share",
  });
  for (const [id, status] of [
    ["sam-share", "settled_in_person"],
    ["jo-share", "confirmed"],
  ]) {
    await ctx.db.insert("stripePayments", {
      orderUserId: id,
      stripeSessionId: id,
      stripePaymentIntentId: id,
      status: "pending",
    });
    await payments.updateStripePaymentByPaymentIntentId._handler(ctx, {
      stripePaymentIntentId: id,
      status: "failed",
    });
    expect(ctx.docs.get(id).settlementStatus).toBe(status);
    await payments.updateStripePaymentBySessionId._handler(ctx, {
      stripeSessionId: id,
      status: "failed",
    });
    expect(ctx.docs.get(id).settlementStatus).toBe(status);
  }
});
