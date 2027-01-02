import { afterAll, beforeAll, expect, test } from "bun:test";
import Stripe from "stripe";

const platform = "/stripe-connect/webhook";
const connect = "/stripe-connect/accounts/webhook";
const config = {
  AUTH_RESEND_KEY: "unused",
  SITE_URL: "https://example.com",
  CONVEX_SITE_URL: "https://example.convex.site",
  STRIPE_SECRET_KEY: "sk_test_fixture",
  STRIPE_WEBHOOK_SECRET: "platform-fixture",
  STRIPE_CONNECT_WEBHOOK_SECRET: "connect-fixture",
};
const original = new Map();
let router;

beforeAll(async () => {
  for (const [name, value] of Object.entries(config)) {
    original.set(name, process.env[name]);
    process.env[name] = value;
  }
  router = (await import("../convex/http")).default;
});
afterAll(() => {
  for (const [name, value] of original) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
});

const runner = {
  type: "account.updated",
  account: "acct_runner",
  livemode: false,
  data: {
    object: {
      id: "acct_runner",
      details_submitted: true,
      charges_enabled: true,
      payouts_enabled: false,
    },
  },
};
const payment = {
  type: "payment_intent.succeeded",
  livemode: false,
  data: { object: { id: "pi_order" } },
};

async function deliver(path, event, options = {}) {
  const payload = JSON.stringify(event);
  const secret =
    path === connect
      ? config.STRIPE_CONNECT_WEBHOOK_SECRET
      : config.STRIPE_WEBHOOK_SECRET;
  const header = await Stripe.webhooks.generateTestHeaderStringAsync({
    payload,
    secret,
    ...options,
  });
  const request = new Request(`https://example.convex.site${path}`, {
    method: "POST",
    body: payload,
    headers: { "stripe-signature": header },
  });
  const writes = [];
  const jobs = [];
  const ctx = {
    runMutation: async (_, args) => writes.push(args),
    runQuery: async (_, args) =>
      args.stripeAccountId === runner.account ? { userId: "runner" } : null,
    scheduler: { runAfter: async (_, __, args) => jobs.push(args) },
  };
  const [action] = router.lookup(path, "POST");
  const { status } = await action._handler(ctx, request);
  return { status, writes, jobs };
}

test("Connect updates only the signing account and the platform settles payments", async () => {
  expect(await deliver(connect, runner)).toEqual({
    status: 200,
    writes: [
      {
        stripeAccountId: "acct_runner",
        onboardingComplete: true,
        chargesEnabled: true,
        payoutsEnabled: false,
      },
    ],
    jobs: [],
  });
  expect((await deliver(platform, payment)).writes).toEqual([
    { stripePaymentIntentId: "pi_order", status: "completed" },
  ]);
  expect(
    (await deliver(connect, { ...runner, account: "acct_other" })).status,
  ).toBe(400);
});

test("wrong endpoint secrets and stale signatures fail verification", async () => {
  for (const options of [
    { secret: config.STRIPE_WEBHOOK_SECRET },
    { timestamp: Math.floor(Date.now() / 1000) - 301 },
  ]) {
    expect(await deliver(connect, runner, options)).toEqual({
      status: 400,
      writes: [],
      jobs: [],
    });
  }
  expect(
    (
      await deliver(platform, payment, {
        secret: config.STRIPE_CONNECT_WEBHOOK_SECRET,
      })
    ).status,
  ).toBe(400);
});

test("wrong event scopes and modes are acknowledged without side effects", async () => {
  for (const [path, event] of [
    [platform, runner],
    [connect, payment],
    [connect, { ...payment, account: runner.account }],
    [connect, { ...runner, livemode: true }],
    [platform, { ...payment, livemode: true }],
    [platform, { ...runner, account: undefined }],
  ]) {
    expect(await deliver(path, event)).toEqual({
      status: 200,
      writes: [],
      jobs: [],
    });
  }
});

test("payout notifications go only to the connected runner", async () => {
  for (const type of ["payout.paid", "payout.failed"]) {
    const event = { ...runner, type, data: { object: { amount: 1250 } } };
    const { status, jobs } = await deliver(connect, event);
    expect(status).toBe(200);
    expect(jobs).toHaveLength(1);
    expect(jobs[0].userId).toBe("runner");
    expect(
      (await deliver(platform, { ...event, account: undefined })).jobs,
    ).toHaveLength(0);
  }
});
