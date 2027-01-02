import { ConvexError, v } from "convex/values";
import type { GuestInvite, GuestOrder } from "../packages/guest";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import {
  internalMutation,
  mutation,
  query,
  type QueryCtx,
  type MutationCtx,
} from "./_generated/server";
import { getUserId } from "./authHelper";
import { calculatePlatformFee } from "./fees";
import {
  accessLifetime,
  digest,
  enabledAccount,
  getAccess,
} from "./lib/guestAccess";

async function openInvite(ctx: QueryCtx, code: string) {
  if (!/^[A-Z0-9]{8}$/.test(code)) return null;
  const invite = await ctx.db
    .query("orderInvites")
    .withIndex("by_code", (q) => q.eq("code", code))
    .first();
  if (
    !invite?.isActive ||
    invite.expiresAt <= Date.now() ||
    invite.usageCount >= Math.min(50, invite.maxUses ?? 50)
  )
    return null;
  const order = await ctx.db.get(invite.orderId);
  if (!order || !open(order) || order.creatorId !== invite.createdBy)
    return null;
  return { invite, order };
}

function open(order: Doc<"orders">) {
  return (
    !order.paused && (order.status === "active" || order.status === "created")
  );
}

function stops(ctx: QueryCtx, orderId: Id<"orders">) {
  return ctx.db
    .query("orderLocations")
    .withIndex("by_orderId", (q) => q.eq("orderId", orderId))
    .collect();
}

async function issue(
  ctx: MutationCtx,
  orderUserId: Id<"orderUsers">,
  hash: string,
  invite?: string,
) {
  const id = await ctx.db.insert("guestAccess", {
    orderUserId,
    digest: hash,
    invite,
    expiresAt: Date.now() + accessLifetime,
  });
  await ctx.scheduler.runAfter(accessLifetime, internal.guests.expire, { id });
}

export const expire = internalMutation({
  args: { id: v.id("guestAccess") },
  handler: async (ctx, { id }) => {
    const access = await ctx.db.get(id);
    if (access && access.expiresAt <= Date.now()) await ctx.db.delete(id);
  },
});

export const preview = query({
  args: { code: v.string() },
  handler: async (ctx, { code }): Promise<GuestInvite | null> => {
    const active = await openInvite(ctx, code);
    if (!active) return null;
    const [runner, locations] = await Promise.all([
      ctx.db.get(active.order.creatorId),
      stops(ctx, active.order._id),
    ]);
    if (!runner || !locations.length) return null;
    return {
      code,
      orderName: active.order.name,
      runner: runner.firstName || "your runner",
      locations: locations.map((s) => s.name),
    };
  },
});

export const join = mutation({
  args: { code: v.string(), name: v.string(), token: v.string() },
  handler: async (ctx, { code, name, token }) => {
    const hash = await digest(token);
    const existing = await ctx.db
      .query("guestAccess")
      .withIndex("by_digest", (q) => q.eq("digest", hash))
      .unique();
    if (existing?.invite === code && existing.expiresAt > Date.now()) return;
    const active = await openInvite(ctx, code);
    if (existing || !active)
      throw new ConvexError("This invite is no longer available.");
    const firstName = name.trim();
    if (!firstName || firstName.length > 40 || /\p{Cc}/u.test(firstName))
      throw new ConvexError("Enter your first name, up to 40 characters.");
    const { order, invite } = active;
    const members = await ctx.db
      .query("orderUsers")
      .withIndex("by_orderId", (q) => q.eq("orderId", order._id))
      .take(50);
    if (members.length >= 50 || !(await stops(ctx, order._id)).length)
      throw new ConvexError("This order isn't accepting more guests.");
    const userId = await ctx.db.insert("users", {
      isGuest: true,
      email: "",
      firstName,
      lastName: "",
    });
    const orderUserId = await ctx.db.insert("orderUsers", {
      orderId: order._id,
      userId,
      status: "ordering",
      amountOwed: 0n,
      settlementStatus: "unpaid",
    });
    await issue(ctx, orderUserId, hash, code);
    await ctx.db.patch(invite._id, { usageCount: invite.usageCount + 1 });
  },
});

export const shareBill = mutation({
  args: { orderUserId: v.id("orderUsers"), token: v.string() },
  handler: async (ctx, { orderUserId, token }) => {
    const runnerId = await getUserId(ctx);
    const member = runnerId && (await ctx.db.get(orderUserId));
    const order = member && (await ctx.db.get(member.orderId));
    if (
      !member ||
      !order ||
      order.creatorId !== runnerId ||
      order.status === "cancelled" ||
      member.amountOwed <= 0n ||
      member.settlementStatus !== "unpaid" ||
      !(await ctx.db.get(member.userId))?.isGuest
    )
      throw new ConvexError("This share is unavailable.");
    const hash = await digest(token);
    if (
      await ctx.db
        .query("guestAccess")
        .withIndex("by_digest", (q) => q.eq("digest", hash))
        .first()
    )
      throw new ConvexError("Please create another link.");
    // Preserve the last sent link when the runner dismisses the share sheet.
    const links = await ctx.db
      .query("guestAccess")
      .withIndex("by_member", (q) => q.eq("orderUserId", orderUserId))
      .order("desc")
      .collect();
    for (const old of links.filter((link) => !link.invite).slice(1))
      await ctx.db.delete(old._id);
    await issue(ctx, orderUserId, hash);
  },
});

function ownItems(ctx: QueryCtx, orderUserId: Id<"orderUsers">) {
  return ctx.db
    .query("orderItems")
    .withIndex("by_orderUserId", (q) => q.eq("orderUserId", orderUserId))
    .collect();
}

export const view = query({
  args: { token: v.string() },
  handler: async (ctx, { token }): Promise<GuestOrder | null> => {
    const access = await getAccess(ctx, token);
    if (!access) return null;
    const { order, user, member } = access;
    const [runner, locations, items] = await Promise.all([
      ctx.db.get(order.creatorId),
      stops(ctx, order._id),
      ownItems(ctx, member._id),
    ]);
    if (!runner) return null;
    const amount = Number(member.amountOwed);
    const paidInPerson = member.settlementStatus === "settled_in_person";
    const editable =
      !!access.access.invite &&
      open(order) &&
      member.settlementStatus === "unpaid" &&
      !amount &&
      items.every((item) => item.priceInCents === undefined);
    const phase =
      order.status === "cancelled"
        ? "cancelled"
        : paidInPerson || member.settlementStatus === "confirmed"
          ? "paid"
          : member.settlementStatus === "claimed"
            ? "pending"
            : amount > 0
              ? "due"
              : order.status === "completed"
                ? "paid"
                : !editable
                  ? "paused"
                  : member.status === "done"
                    ? "waiting"
                    : "ordering";
    const canPay =
      (phase === "due" || phase === "pending") &&
      (order.paused || order.status === "completed") &&
      !!(await enabledAccount(ctx, order.creatorId));
    // Quotes use current pricing. Receipts and in-flight checkouts keep their fee.
    let fee = 0;
    if (phase === "pending") {
      const attempt = await ctx.db
        .query("guestCheckouts")
        .withIndex("by_member", (q) => q.eq("orderUserId", member._id))
        .unique();
      fee = attempt?.fee ?? 0;
    } else if (member.settlementStatus === "confirmed" && amount > 0) {
      const payment = await ctx.db
        .query("stripePayments")
        .withIndex("by_orderUserId", (q) => q.eq("orderUserId", member._id))
        .order("desc")
        .first();
      fee = payment?.platformFee ?? 0;
    } else if (canPay) {
      fee = calculatePlatformFee(amount);
    }
    items.sort((a, b) => a.sortOrder - b.sortOrder);
    return {
      name: user.firstName,
      runner: runner.firstName || "your runner",
      orderName: order.name,
      phase,
      editable,
      amount,
      paidInPerson,
      canPay,
      fee,
      locations: locations
        .map((location) => ({
          id: location._id,
          name: location.name,
          items: items
            .filter((item) => item.orderLocationId === location._id)
            .map((item) => ({
              text: item.text,
              price:
                item.priceInCents === undefined
                  ? null
                  : Number(item.priceInCents),
            })),
        }))
        .filter((location) => editable || location.items.length > 0),
    };
  },
});

export const submit = mutation({
  args: {
    token: v.string(),
    locations: v.array(
      v.object({ id: v.string(), items: v.array(v.string()) }),
    ),
  },
  handler: async (ctx, { token, locations }) => {
    const access = await getAccess(ctx, token);
    if (
      !access?.access.invite ||
      !open(access.order) ||
      access.member.amountOwed !== 0n ||
      access.member.settlementStatus !== "unpaid"
    )
      throw new ConvexError("This order is no longer accepting changes.");
    const { order, member } = access;
    const [actual, old] = await Promise.all([
      stops(ctx, order._id),
      ownItems(ctx, member._id),
    ]);
    const drafts = new Map(locations.map((s) => [s.id, s.items]));
    if (
      old.some((item) => item.priceInCents !== undefined) ||
      locations.length !== actual.length ||
      !actual.every((s) => drafts.has(s._id))
    )
      throw new ConvexError("The stops have changed. Refresh and try again.");
    const lines = actual.flatMap((stop) => {
      const entries = drafts.get(stop._id) ?? [];
      if (entries.length > 25)
        throw new ConvexError("Use up to 25 items per stop.");
      return entries.map((line, sortOrder) => {
        const text = line.trim();
        if (!text || text.length > 200 || /\p{Cc}/u.test(text))
          throw new ConvexError("Use one item per line, up to 200 characters.");
        return {
          orderUserId: member._id,
          orderLocationId: stop._id,
          text,
          sortOrder,
        };
      });
    });
    if (!lines.length) throw new ConvexError("Add an item before sending.");
    for (const item of old) await ctx.db.delete(item._id);
    for (const line of lines) await ctx.db.insert("orderItems", line);
    if (member.status !== "done") {
      await ctx.db.patch(member._id, { status: "done" });
      await ctx.scheduler.runAfter(0, internal.pushNotifications.sendToUser, {
        userId: order.creatorId,
        title: "Guest order received",
        body: `A guest added their items to ${order.name}`,
        data: { type: "order_join", orderId: order._id },
      });
    }
  },
});
