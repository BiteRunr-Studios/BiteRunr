"use node";

import { ConvexError, v } from "convex/values";
import Stripe from "stripe";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { action, internalAction, type ActionCtx } from "./_generated/server";
import { checkoutOrigin } from "./lib/guestAccess";

// Hosted checkout stays opt-in and test-only while the provider is undecided.
// The return URL never contains the guest's capability or proves payment.
async function reconcile(
  ctx: ActionCtx,
  id: Id<"guestCheckouts">,
  cancel = false,
): Promise<string | null> {
  const attempt = await ctx.runQuery(internal.guestPayments.attempt, { id });
  if (!attempt) return null;
  const origin = checkoutOrigin();
  const key = process.env.STRIPE_SECRET_KEY;
  if (!origin || !key) throw new ConvexError("Checkout is unavailable.");
  const stripe = new Stripe(key);
  const total = attempt.amount + attempt.fee;
  // A retry using the same reservation recovers a lost session creation response.
  if (!attempt.sessionId && Date.now() >= attempt.expiresAt * 1000) {
    await ctx.runMutation(internal.guestPayments.record, {
      id,
      result: "expired",
    });
    return null;
  }
  let session = attempt.sessionId
    ? await stripe.checkout.sessions.retrieve(attempt.sessionId)
    : await stripe.checkout.sessions.create(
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
  if (
    session.livemode ||
    session.client_reference_id !== id ||
    session.amount_total !== total ||
    session.currency !== "cad"
  )
    throw new Error("Guest checkout did not match its reservation.");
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
  return active && session.status === "open" ? session.url : null;
}

export const start = action({
  args: { token: v.string(), expectedTotal: v.number() },
  handler: async (ctx, args): Promise<string | null> => {
    const id = await ctx.runMutation(internal.guestPayments.reserve, args);
    return reconcile(ctx, id);
  },
});
export const resume = action({
  args: { token: v.string(), cancel: v.boolean() },
  handler: async (ctx, { token, cancel }): Promise<void> => {
    const id = await ctx.runQuery(internal.guestPayments.find, { token });
    if (id) await reconcile(ctx, id, cancel);
  },
});

// Recover closed tabs and interrupted redirects independently of the browser.
export const refresh = internalAction({
  args: { id: v.id("guestCheckouts") },
  handler: async (ctx, { id }): Promise<void> => {
    const attempt = await ctx.runQuery(internal.guestPayments.attempt, { id });
    if (!attempt) return;
    try {
      await reconcile(ctx, id);
    } finally {
      if (
        Date.now() < (attempt.expiresAt + 3600) * 1000 &&
        (await ctx.runQuery(internal.guestPayments.attempt, { id }))
      )
        await ctx.scheduler.runAfter(120000, internal.guestCheckout.refresh, {
          id,
        });
    }
  },
});
