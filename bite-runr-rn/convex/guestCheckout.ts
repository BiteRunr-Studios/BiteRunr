"use node";

import { ConvexError, v } from "convex/values";
import Stripe from "stripe";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { action, internalAction, type ActionCtx } from "./_generated/server";
import { checkoutOrigin } from "./lib/guestAccess";

// Allow a minute for transit and clock skew above Stripe's 30-minute minimum.
const minimumLifetime = 31 * 60 * 1000;

type Checkout = { url: string | null; lapsed: boolean };

// Stripe may forget an idempotency key after a day, so look for the session too.
async function findSession(
  stripe: Stripe,
  attempt: Doc<"guestCheckouts">,
): Promise<Stripe.Checkout.Session | null> {
  const created = {
    gte: Math.floor(attempt._creationTime / 1000) - 60,
    lte: attempt.expiresAt,
  };
  for await (const session of stripe.checkout.sessions.list({
    created,
    limit: 100,
  }))
    if (session.client_reference_id === attempt._id) return session;
  return null;
}

// Hosted checkout stays opt-in and test-only while the provider is undecided.
// The return URL never contains the guest's capability or proves payment.
async function reconcile(
  ctx: ActionCtx,
  id: Id<"guestCheckouts">,
  cancel = false,
): Promise<Checkout> {
  const attempt = await ctx.runQuery(internal.guestPayments.attempt, { id });
  if (!attempt || attempt.review) return { url: null, lapsed: false };
  const origin = checkoutOrigin();
  const key = process.env.STRIPE_SECRET_KEY;
  if (!origin || !key) throw new ConvexError("Checkout is unavailable.");
  const stripe = new Stripe(key);
  const total = attempt.amount + attempt.fee;
  let session: Stripe.Checkout.Session;
  if (attempt.sessionId) {
    session = await stripe.checkout.sessions.retrieve(attempt.sessionId);
  } else if (attempt.expiresAt * 1000 - Date.now() <= minimumLifetime) {
    // Creation may have succeeded even if the response was lost. Never send
    // an invalid expiry or release a claim while the lookup is inconclusive.
    const existing = await findSession(stripe, attempt);
    if (!existing) {
      await ctx.runMutation(internal.guestPayments.record, {
        id,
        result: "expired",
      });
      return { url: null, lapsed: true };
    }
    session = existing;
  } else {
    // Reuse the original key and parameters for every retry.
    session = await stripe.checkout.sessions.create(
      {
        mode: "payment",
        payment_method_types: ["card"],
        client_reference_id: id,
        expires_at: attempt.expiresAt,
        line_items: [
          {
            quantity: 1,
            price_data: {
              unit_amount: total,
              currency: "cad",
              product_data: { name: "BiteRunr · Guest share including fee" },
            },
          },
        ],
        payment_intent_data: {
          application_fee_amount: attempt.fee,
          transfer_data: { destination: attempt.destination },
        },
        success_url: `${origin}/return`,
        cancel_url: `${origin}/return?cancel=1`,
      },
      { idempotencyKey: `guest-${id}` },
    );
  }
  if (
    session.livemode ||
    session.client_reference_id !== id ||
    session.amount_total !== total ||
    session.currency !== "cad"
  ) {
    await ctx.runMutation(internal.guestPayments.record, {
      id,
      sessionId: session.id,
      result: "mismatch",
    });
    throw new ConvexError("This payment needs a manual check.");
  }
  if (cancel && session.status === "open")
    session = await stripe.checkout.sessions.expire(session.id);
  const result =
    session.payment_status === "paid"
      ? "paid"
      : session.status === "expired"
        ? "expired"
        : "open";
  const active: boolean = await ctx.runMutation(internal.guestPayments.record, {
    id,
    sessionId: session.id,
    result,
  });
  return {
    url: active && session.status === "open" ? session.url : null,
    lapsed: result === "expired",
  };
}

export const start = action({
  args: { token: v.string(), expectedTotal: v.number() },
  handler: async (ctx, args): Promise<string | null> => {
    const reserve = () => ctx.runMutation(internal.guestPayments.reserve, args);
    let checkout = await reconcile(ctx, await reserve());
    // A new reservation has its own idempotency key and a full hour to pay.
    if (checkout.lapsed) checkout = await reconcile(ctx, await reserve());
    return checkout.url;
  },
});
export const resume = action({
  args: { token: v.string(), cancel: v.boolean() },
  handler: async (ctx, { token, cancel }): Promise<void> => {
    const id = await ctx.runQuery(internal.guestPayments.find, { token });
    if (id) await reconcile(ctx, id, cancel);
  },
});

// One recovery pass. guestPayments.recover decides when to try again.
export const check = internalAction({
  args: { id: v.id("guestCheckouts") },
  handler: async (ctx, { id }): Promise<void> => {
    await reconcile(ctx, id);
  },
});

// Jobs scheduled before guestPayments.recover existed still call this name.
export const refresh = internalAction({
  args: { id: v.id("guestCheckouts") },
  handler: async (ctx, { id }): Promise<void> => {
    await ctx.runMutation(internal.guestPayments.recover, { id });
  },
});
