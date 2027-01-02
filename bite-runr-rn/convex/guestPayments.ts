import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation, internalQuery } from "./_generated/server";
import { calculatePlatformFee } from "./fees";
import { enabledAccount, getAccess } from "./lib/guestAccess";

// Only the server chooses the runner, the share and the fee. Repeated clicks
// (including another browser on a private link) resolve to the same attempt.
export const reserve = internalMutation({
  args: { token: v.string(), expectedTotal: v.number() },
  handler: async (ctx, { token, expectedTotal }) => {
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
      member.settlementStatus === "claimed" &&
      attempt.destination === destination &&
      attempt.amount === amount
    )
      return attempt._id;
    if (attempt || member.settlementStatus !== "unpaid")
      throw new ConvexError("Check the payment status before paying again.");
    const id = await ctx.db.insert("guestCheckouts", {
      orderUserId: member._id,
      destination,
      amount,
      fee,
      expiresAt: Math.floor(Date.now() / 1000) + 3600,
    });
    await ctx.db.patch(member._id, { settlementStatus: "claimed" });
    await ctx.scheduler.runAfter(60000, internal.guestCheckout.refresh, { id });
    return id;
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

export const record = internalMutation({
  args: {
    id: v.id("guestCheckouts"),
    sessionId: v.optional(v.string()),
    result: v.union(v.literal("open"), v.literal("paid"), v.literal("expired")),
  },
  handler: async (ctx, { id, sessionId, result }) => {
    const attempt = await ctx.db.get(id);
    if (!attempt || (attempt.sessionId && attempt.sessionId !== sessionId))
      return false;
    if (result === "open") {
      if (!attempt.sessionId && sessionId)
        await ctx.db.patch(id, { sessionId });
      return true;
    }
    const member = await ctx.db.get(attempt.orderUserId);
    if (member?.settlementStatus === "claimed") {
      if (result === "paid") {
        if (!sessionId) throw new Error("Missing checkout session");
        const order = await ctx.db.get(member.orderId);
        if (!order || member.amountOwed !== BigInt(attempt.amount))
          throw new Error("Guest settlement needs review");
        await ctx.db.insert("stripePayments", {
          orderId: order._id,
          orderUserId: member._id,
          buyerId: member.userId,
          sellerId: order.creatorId,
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
      } else if (result === "expired") {
        await ctx.db.patch(member._id, { settlementStatus: "unpaid" });
      }
    }
    await ctx.db.delete(id);
    return false;
  },
});
