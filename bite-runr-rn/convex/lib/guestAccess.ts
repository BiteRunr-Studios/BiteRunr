import { ConvexError } from "convex/values";
import type { Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";

export function isGuestUser(
  user: { isGuest?: boolean; email?: string } | null | undefined,
) {
  return user?.isGuest === true || user?.email?.trim() === "";
}

export const accessLifetime = 7 * 24 * 60 * 60 * 1000;
export function hex(bytes: Uint8Array) {
  return Array.from(bytes, (value) => value.toString(16).padStart(2, "0")).join(
    "",
  );
}

export async function digest(token: string) {
  if (!/^[a-f0-9]{64}$/.test(token))
    throw new ConvexError("Invalid guest link.");
  return hex(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)),
    ),
  );
}

export async function getAccess(ctx: QueryCtx, token: string) {
  const hash = await digest(token);
  const access = await ctx.db
    .query("guestAccess")
    .withIndex("by_digest", (q) => q.eq("digest", hash))
    .unique();
  if (!access || access.expiresAt <= Date.now()) return null;
  const member = await ctx.db.get(access.orderUserId);
  if (!member) return null;
  const [user, order] = await Promise.all([
    ctx.db.get(member.userId),
    ctx.db.get(member.orderId),
  ]);
  if (!order || !user?.isGuest || member.userId === order.creatorId)
    return null;
  return { access, member, order, user };
}

export async function removeGuest(
  ctx: MutationCtx,
  memberId: Id<"orderUsers">,
  userId: Id<"users">,
) {
  const user = await ctx.db.get(userId);
  if (!user?.isGuest) return;
  const keys = await ctx.db
    .query("guestAccess")
    .withIndex("by_member", (q) => q.eq("orderUserId", memberId))
    .collect();
  for (const key of keys) await ctx.db.delete(key._id);
  await ctx.db.delete(userId);
}

export function checkoutOrigin() {
  // No live checkout while the reimbursement provider is under review.
  if (
    !process.env.STRIPE_SECRET_KEY?.startsWith("sk_test_") ||
    process.env.GUEST_CHECKOUT !== "stripe-test"
  )
    return null;
  try {
    const url = new URL(process.env.GUEST_WEB_ORIGIN ?? "");
    if (
      url.origin !== process.env.GUEST_WEB_ORIGIN ||
      (url.protocol !== "https:" &&
        !(
          url.protocol === "http:" &&
          ["localhost", "127.0.0.1"].includes(url.hostname)
        ))
    )
      return null;
    return url.origin;
  } catch {
    return null;
  }
}

export async function enabledAccount(ctx: QueryCtx, creatorId: Id<"users">) {
  if (!checkoutOrigin()) return null;
  const account = await ctx.db
    .query("connectedAccounts")
    .withIndex("by_userId", (q) => q.eq("userId", creatorId))
    .first();
  return account?.chargesEnabled &&
    account.payoutsEnabled &&
    account.onboardingComplete
    ? account.stripeAccountId
    : null;
}
