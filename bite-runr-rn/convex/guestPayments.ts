import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import {
  internalMutation,
  internalQuery,
  type QueryCtx,
} from "./_generated/server";
import { calculatePlatformFee } from "./fees";
import { enabledAccount, getAccess } from "./lib/guestAccess";

const retryEvery = 2 * 60 * 1000;
const retryAtMost = 6 * 60 * 60 * 1000;

// Only the server chooses the runner, the share and the fee. Repeated clicks
// (including another browser on a private link) resolve to the same attempt.
export const reserve = internalMutation({
  args: { token: v.string(), expectedTotal: v.number() },
  handler: async (
    ctx,
    { token, expectedTotal },
  ): Promise<Id<"guestCheckouts">> => {
    const access = await getAccess(ctx, token);
    if (!access) throw new ConvexError("Ask your runner for a new link.");
    const { member, order } = access;
    const destination = await enabledAccount(ctx, order.creatorId);
    const amount = Number(member.amountOwed);
    const attempt = await ctx.db
      .query("guestCheckouts")
      .withIndex("by_member", (q) => q.eq("orderUserId", member._id))
      .unique();
    // A resumed Stripe session keeps the price the guest agreed to.
    const fee = attempt?.fee ?? calculatePlatformFee(amount);
    if (
      !destination ||
      order.status === "cancelled" ||
      (!order.paused && order.status !== "completed") ||
      amount <= 0 ||
      amount + fee !== expectedTotal ||
      !Number.isSafeInteger(expectedTotal) ||
      expectedTotal > 99999999
    )
      throw new ConvexError(
        "This bill has changed. Check your share and try again.",
      );
    if (
      attempt &&
      !attempt.review &&
      member.settlementStatus === "claimed" &&
      attempt.destination === destination &&
      attempt.amount === amount
    )
      return attempt._id;
    if (attempt || member.settlementStatus !== "unpaid")
      throw new ConvexError("Check the payment status before paying again.");
    const id = await ctx.db.insert("guestCheckouts", {
      orderUserId: member._id,
      runnerId: order.creatorId,
      destination,
      amount,
      fee,
      expiresAt: Math.floor(Date.now() / 1000) + 3600,
    });
    await ctx.db.patch(member._id, { settlementStatus: "claimed" });
    await ctx.scheduler.runAfter(60000, internal.guestPayments.recover, { id });
    return id;
  },
});

// Recover closed tabs and interrupted redirects independently of the browser.
// Scheduled mutations run exactly once, so a lost action cannot end the chain.
// Once the session is past its expiry, each wait doubles up to the limit.
export const recover = internalMutation({
  args: { id: v.id("guestCheckouts") },
  handler: async (ctx, { id }): Promise<void> => {
    const attempt = await ctx.db.get(id);
    if (!attempt || attempt.review) return;
    const overdue = Date.now() - attempt.expiresAt * 1000;
    await ctx.scheduler.runAfter(0, internal.guestCheckout.check, { id });
    await ctx.scheduler.runAfter(
      Math.min(Math.max(overdue, retryEvery), retryAtMost),
      internal.guestPayments.recover,
      { id },
    );
  },
});

export const attempt = internalQuery({
  args: { id: v.id("guestCheckouts") },
  handler: (ctx, { id }) => ctx.db.get(id),
});

export const find = internalQuery({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const access = await getAccess(ctx, token);
    if (!access) return null;
    const pending = await ctx.db
      .query("guestCheckouts")
      .withIndex("by_member", (q) => q.eq("orderUserId", access.member._id))
      .unique();
    return pending?._id ?? null;
  },
});

// Credit whoever the money was sent to, even if the order has a new runner.
async function paidRunner(ctx: QueryCtx, attempt: Doc<"guestCheckouts">) {
  if (attempt.runnerId) return attempt.runnerId;
  const account = await ctx.db
    .query("connectedAccounts")
    .withIndex("by_stripeAccountId", (q) =>
      q.eq("stripeAccountId", attempt.destination),
    )
    .first();
  return account?.userId ?? null;
}

export const record = internalMutation({
  args: {
    id: v.id("guestCheckouts"),
    sessionId: v.optional(v.string()),
    result: v.union(
      v.literal("open"),
      v.literal("paid"),
      v.literal("expired"),
      v.literal("mismatch"),
    ),
  },
  handler: async (ctx, { id, sessionId, result }) => {
    const attempt = await ctx.db.get(id);
    if (
      !attempt ||
      attempt.review ||
      (attempt.sessionId && attempt.sessionId !== sessionId)
    )
      return false;
    if (result === "open") {
      if (!attempt.sessionId && sessionId)
        await ctx.db.patch(id, { sessionId });
      return true;
    }
    const member = await ctx.db.get(attempt.orderUserId);
    if (result === "expired") {
      if (member?.settlementStatus === "claimed")
        await ctx.db.patch(member._id, { settlementStatus: "unpaid" });
      await ctx.db.delete(id);
      return false;
    }
    if (!sessionId) throw new Error("Missing checkout session");
    // Keep the attempt and the member's status, so nothing is paid twice.
    const flag = async (
      review: NonNullable<Doc<"guestCheckouts">["review"]>,
    ) => {
      await ctx.db.patch(id, { sessionId, review });
      console.error(`Guest checkout ${id} needs review: ${review}`);
      return false;
    };
    if (result === "mismatch") return flag("session_mismatch");
    if (!member) return flag("participant_removed");
    const order = await ctx.db.get(member.orderId);
    if (!order) return flag("order_missing");
    if (member.settlementStatus !== "claimed")
      return flag("settlement_changed");
    if (member.amountOwed !== BigInt(attempt.amount))
      return flag("amount_changed");
    const sellerId = await paidRunner(ctx, attempt);
    if (!sellerId) return flag("runner_unknown");
    await ctx.db.insert("stripePayments", {
      orderId: order._id,
      orderUserId: member._id,
      buyerId: member.userId,
      sellerId,
      stripeSessionId: sessionId,
      amount: attempt.amount + attempt.fee,
      platformFee: attempt.fee,
      currency: "cad",
      description: "Guest checkout (sandbox)",
      status: "completed",
      createdAt: attempt._creationTime,
      updatedAt: Date.now(),
    });
    await ctx.db.patch(member._id, { settlementStatus: "confirmed" });
    await ctx.db.delete(id);
    return false;
  },
});
