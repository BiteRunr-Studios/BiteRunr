import {
  afterAll,
  beforeAll,
  beforeEach,
  expect,
  setSystemTime,
  spyOn,
  test,
} from "bun:test";
import { getFunctionName } from "convex/server";
import Stripe from "stripe";
import { createCtx } from "./guest-fixture";

const payments = await import("../convex/guestPayments");
const checkout = await import("../convex/guestCheckout");
const { digest } = await import("../convex/lib/guestAccess");

const token = "a".repeat(64);
const start = Date.UTC(2030, 0, 1);
const minute = 60 * 1000;
const hour = 60 * minute;
const config = {
  GUEST_CHECKOUT: "stripe-test",
  GUEST_WEB_ORIGIN: "https://example.test",
  STRIPE_SECRET_KEY: "sk_test_fixture",
};
const original = Object.keys(config).map((key) => [key, process.env[key]]);

// An in-memory Stripe: replays saved results by key and rejects late expiries.
const sessions = Object.getPrototypeOf(
  new Stripe("sk_test_fixture").checkout.sessions,
);
const spies = [];
let stripe;
function copy(session) {
  return { ...session };
}
const fake = {
  async create(params, { idempotencyKey }) {
    stripe.creates.push({ key: idempotencyKey, expiresAt: params.expires_at });
    if (stripe.fail === "before") throw new Error("Connection lost");
    if (stripe.fail instanceof Error) throw stripe.fail;
    let saved = stripe.keys.get(idempotencyKey);
    if (!saved) {
      if (params.expires_at * 1000 - Date.now() < 30 * minute)
        throw new Stripe.errors.StripeInvalidRequestError({
          type: "invalid_request_error",
          param: "expires_at",
          statusCode: 400,
        });
      const id = `cs_${stripe.sessions.size + 1}`;
      const session = {
        id,
        url: `https://checkout.stripe.com/${id}`,
        livemode: false,
        client_reference_id: params.client_reference_id,
        amount_total: params.line_items[0].price_data.unit_amount,
        currency: "cad",
        created: Math.floor(Date.now() / 1000),
        status: "open",
        payment_status: "unpaid",
      };
      stripe.sessions.set(id, session);
      saved = copy(session);
      stripe.keys.set(idempotencyKey, saved);
    }
    if (stripe.fail === "after") throw new Error("Connection lost");
    return copy(saved);
  },
  list({ created }) {
    stripe.lists.push(created);
    if (stripe.fail instanceof Error) throw stripe.fail;
    return (async function* () {
      for (const session of stripe.sessions.values())
        if (session.created >= created.gte && session.created <= created.lte)
          yield copy(session);
    })();
  },
  async retrieve(id) {
    stripe.retrieves++;
    return copy(stripe.sessions.get(id));
  },
  async expire(id) {
    stripe.sessions.get(id).status = "expired";
    return copy(stripe.sessions.get(id));
  },
};

beforeAll(() => {
  Object.assign(process.env, config);
  for (const name of Object.keys(fake))
    spies.push(spyOn(sessions, name).mockImplementation(fake[name]));
  spies.push(spyOn(console, "error").mockImplementation(() => {}));
});
beforeEach(() => {
  setSystemTime(new Date(start));
  stripe = {
    creates: [],
    retrieves: 0,
    lists: [],
    fail: null,
    keys: new Map(),
    sessions: new Map(),
  };
});
afterAll(() => {
  setSystemTime();
  for (const spy of spies) spy.mockRestore();
  for (const [key, value] of original)
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
});

async function setup() {
  const account = (userId) => ({
    _id: `account-${userId}`,
    userId,
    stripeAccountId: `acct_${userId}`,
    chargesEnabled: true,
    payoutsEnabled: true,
    onboardingComplete: true,
  });
  const ctx = createCtx({
    users: [
      { _id: "alex", firstName: "Alex" },
      { _id: "sam", firstName: "Sam" },
      { _id: "guest", firstName: "Jo", isGuest: true },
    ],
    orders: [
      { _id: "lunch", creatorId: "alex", paused: true, status: "active" },
    ],
    orderUsers: [
      {
        _id: "member",
        orderId: "lunch",
        userId: "guest",
        amountOwed: 1250n,
        settlementStatus: "unpaid",
      },
    ],
    guestAccess: [
      {
        _id: "access",
        orderUserId: "member",
        digest: await digest(token),
        expiresAt: start + 100 * hour,
      },
    ],
    guestCheckouts: [],
    connectedAccounts: [account("alex"), account("sam")],
  });
  const run = (ref, args) => {
    const [file, name] = getFunctionName(ref).split(":");
    expect(file).toBe("guestPayments");
    return payments[name]._handler(ctx, args);
  };
  ctx.runQuery = run;
  ctx.runMutation = run;
  return ctx;
}
const reserve = (ctx) =>
  payments.reserve._handler(ctx, { token, expectedTotal: 1390 });
const pay = (ctx) =>
  checkout.start._handler(ctx, { token, expectedTotal: 1390 });
const check = (ctx, id) => checkout.check._handler(ctx, { id });
const at = (ms) => setSystemTime(new Date(start + ms));
const member = (ctx) => ctx.docs.get("member");
const attempts = (ctx) => ctx.tables.guestCheckouts;
function markPaid(id = "cs_1") {
  Object.assign(stripe.sessions.get(id), {
    status: "complete",
    payment_status: "paid",
  });
}

test("a stale reservation that never reached Stripe is replaced on the next click", async () => {
  const ctx = await setup();
  stripe.fail = "before";
  await expect(pay(ctx)).rejects.toThrow("Connection lost");
  const [old] = attempts(ctx);
  stripe.fail = null;
  at(40 * minute);

  expect(await pay(ctx)).toBe("https://checkout.stripe.com/cs_1");
  expect(attempts(ctx)).toHaveLength(1);
  expect(attempts(ctx)[0]._id).not.toBe(old._id);
  expect(attempts(ctx)[0].expiresAt * 1000).toBe(start + 100 * minute);
  // Look for a lost response before replacing the stale reservation.
  expect(stripe.lists).toHaveLength(1);
  expect(stripe.creates.map(({ key }) => key)).toEqual([
    `guest-${old._id}`,
    `guest-${attempts(ctx)[0]._id}`,
  ]);
  expect(stripe.creates[1].expiresAt).toBe(attempts(ctx)[0].expiresAt);
  expect(stripe.sessions.size).toBe(1);
  expect(member(ctx).settlementStatus).toBe("claimed");
});

test("background recovery releases a stale reservation without a new session", async () => {
  const ctx = await setup();
  const id = await reserve(ctx);
  at(40 * minute);
  await check(ctx, id);
  expect(attempts(ctx)).toHaveLength(0);
  expect(member(ctx).settlementStatus).toBe("unpaid");
  expect(stripe.sessions.size).toBe(0);
});

test("a session whose creation response was lost is reused, not duplicated", async () => {
  const ctx = await setup();
  stripe.fail = "after";
  await expect(pay(ctx)).rejects.toThrow("Connection lost");
  stripe.fail = null;
  at(10 * minute);
  expect(await pay(ctx)).toBe("https://checkout.stripe.com/cs_1");
  expect(stripe.creates[1]).toEqual(stripe.creates[0]);
  expect(stripe.sessions.size).toBe(1);
  expect(attempts(ctx)[0].sessionId).toBe("cs_1");
});

test("a late lookup uses the session's current status, even after expiry", async () => {
  const ctx = await setup();
  stripe.fail = "after";
  await expect(pay(ctx)).rejects.toThrow();
  stripe.fail = null;
  markPaid();
  at(2 * hour);
  await check(ctx, attempts(ctx)[0]._id);
  expect(member(ctx).settlementStatus).toBe("confirmed");
  expect(ctx.tables.stripePayments).toHaveLength(1);
});

test("a paid session is still found after Stripe forgets the idempotency key", async () => {
  const ctx = await setup();
  stripe.fail = "after";
  await expect(pay(ctx)).rejects.toThrow();
  stripe.fail = null;
  attempts(ctx)[0]._creationTime = start;
  markPaid();
  stripe.keys.clear();
  at(30 * hour);
  await check(ctx, attempts(ctx)[0]._id);
  expect(stripe.lists).toHaveLength(1);
  expect(stripe.sessions.size).toBe(1);
  expect(member(ctx).settlementStatus).toBe("confirmed");
  expect(ctx.tables.stripePayments[0].stripeSessionId).toBe("cs_1");
});

test("jobs queued before this change join the new recovery schedule", async () => {
  const ctx = await setup();
  const id = await reserve(ctx);
  ctx.scheduled.length = 0;
  await checkout.refresh._handler(ctx, { id });
  expect(ctx.scheduled.map(({ fn }) => getFunctionName(fn))).toEqual([
    "guestCheckout:check",
    "guestPayments:recover",
  ]);
});

test("unknown creation outcomes never release the reservation", async () => {
  const ctx = await setup();
  const id = await reserve(ctx);
  const { errors } = Stripe;
  for (const [time, error] of [
    [40 * minute, new Error("Connection lost")],
    [40 * minute, new errors.StripeAPIError({ statusCode: 500 })],
    [40 * minute, new errors.StripeIdempotencyError({ statusCode: 400 })],
    [
      40 * minute,
      new errors.StripeInvalidRequestError({
        type: "invalid_request_error",
        statusCode: 409,
      }),
    ],
    // Too early: a delayed first request could still create a session.
    [
      5 * minute,
      new errors.StripeInvalidRequestError({
        type: "invalid_request_error",
        statusCode: 400,
      }),
    ],
    [3 * hour, new Error("Connection lost")],
  ]) {
    at(time);
    stripe.fail = error;
    await expect(check(ctx, id)).rejects.toThrow();
    expect(attempts(ctx)).toHaveLength(1);
    expect(member(ctx).settlementStatus).toBe("claimed");
  }
});

test("an expired session is replaced in one click", async () => {
  const ctx = await setup();
  await pay(ctx);
  at(61 * minute);
  stripe.sessions.get("cs_1").status = "expired";
  expect(await pay(ctx)).toBe("https://checkout.stripe.com/cs_2");
  expect(attempts(ctx)).toHaveLength(1);
});

test("recovery backs off to a limit and continues until the attempt is resolved", async () => {
  const ctx = await setup();
  const id = await reserve(ctx);
  const names = () => ctx.scheduled.map(({ fn }) => getFunctionName(fn));
  expect(names()).toEqual(["guestPayments:recover"]);
  for (const [time, delay] of [
    [minute, 2 * minute],
    [hour, 2 * minute],
    [hour + 10 * minute, 10 * minute],
    [3 * hour, 2 * hour],
    [200 * hour, 6 * hour],
  ]) {
    at(time);
    ctx.scheduled.length = 0;
    await payments.recover._handler(ctx, { id });
    expect(names()).toEqual(["guestCheckout:check", "guestPayments:recover"]);
    expect(ctx.scheduled.map(({ delayMs }) => delayMs)).toEqual([0, delay]);
  }
  await check(ctx, id);
  ctx.scheduled.length = 0;
  await payments.recover._handler(ctx, { id });
  expect(ctx.scheduled).toHaveLength(0);
});

test("payment credits the runner at reservation after the order is reassigned", async () => {
  const ctx = await setup();
  await pay(ctx);
  expect(attempts(ctx)[0].runnerId).toBe("alex");
  ctx.docs.get("lunch").creatorId = "sam";
  markPaid();
  await check(ctx, attempts(ctx)[0]._id);
  expect(ctx.tables.stripePayments).toMatchObject([
    { sellerId: "alex", stripeSessionId: "cs_1", amount: 1390 },
  ]);
  expect(attempts(ctx)).toHaveLength(0);
});

test("older reservations credit the owner of the paid account, or are flagged", async () => {
  for (const known of [true, false]) {
    const ctx = await setup();
    const id = await reserve(ctx);
    delete attempts(ctx)[0].runnerId;
    ctx.docs.get("lunch").creatorId = "sam";
    if (!known) ctx.tables.connectedAccounts = [];
    await payments.record._handler(ctx, {
      id,
      sessionId: "cs_old",
      result: "paid",
    });
    expect(ctx.tables.stripePayments.map((row) => row.sellerId)).toEqual(
      known ? ["alex"] : [],
    );
    expect(attempts(ctx).map((row) => row.review)).toEqual(
      known ? [] : ["runner_unknown"],
    );
  }
});

test.each([
  ["participant_removed", (ctx) => ctx.db.delete("member")],
  ["order_missing", (ctx) => ctx.db.delete("lunch")],
  [
    "settlement_changed",
    (ctx) => {
      member(ctx).settlementStatus = "settled_in_person";
    },
  ],
  [
    "amount_changed",
    (ctx) => {
      member(ctx).amountOwed = 900n;
    },
  ],
  [
    "session_mismatch",
    () => {
      stripe.sessions.get("cs_1").amount_total = 1;
    },
  ],
])("a paid checkout is kept for review: %s", async (review, change) => {
  const ctx = await setup();
  await pay(ctx);
  const id = attempts(ctx)[0]._id;
  await change(ctx);
  const status = member(ctx)?.settlementStatus;
  markPaid();
  await check(ctx, id).catch((error) => {
    if (review !== "session_mismatch") throw error;
  });

  const kept = {
    _id: id,
    review,
    sessionId: "cs_1",
    runnerId: "alex",
    destination: "acct_alex",
    amount: 1250,
    fee: 140,
  };
  expect(attempts(ctx)).toMatchObject([kept]);
  expect(ctx.tables.stripePayments).toHaveLength(0);
  expect(member(ctx)?.settlementStatus).toBe(status);

  // Nothing retries, overwrites or pays a flagged attempt again.
  const calls = stripe.creates.length + stripe.retrieves;
  ctx.scheduled.length = 0;
  await payments.recover._handler(ctx, { id });
  await check(ctx, id);
  for (const result of ["open", "expired", "paid"])
    expect(
      await payments.record._handler(ctx, { id, sessionId: "cs_1", result }),
    ).toBe(false);
  if (member(ctx)) member(ctx).amountOwed = 1250n;
  await expect(pay(ctx)).rejects.toThrow();
  expect(ctx.scheduled).toHaveLength(0);
  expect(stripe.creates.length + stripe.retrieves).toBe(calls);
  expect(attempts(ctx)).toMatchObject([kept]);
});

test("an unpaid checkout for a removed participant is cleaned up", async () => {
  const ctx = await setup();
  await pay(ctx);
  await ctx.db.delete("member");
  stripe.sessions.get("cs_1").status = "expired";
  await check(ctx, attempts(ctx)[0]._id);
  expect(attempts(ctx)).toHaveLength(0);
});
