import { removeGuest } from "./lib/guestAccess";
import { v } from "convex/values";
import { query, mutation } from "./_generated/server";
import { internal } from "./_generated/api";
import { getUserId } from "./authHelper";
import { orderUserStatusValidator } from "./schema";

// Get the current user's orderUser for a specific order
export const getForOrder = query({
  args: { orderId: v.id("orders") },
  handler: async (ctx, args) => {
    const userId = await getUserId(ctx);
    if (!userId) return null;

    return await ctx.db
      .query("orderUsers")
      .withIndex("by_userId_orderId", (q) =>
        q.eq("userId", userId).eq("orderId", args.orderId),
      )
      .first();
  },
});

// Set the status of the current user in an order
export const setStatus = mutation({
  args: {
    orderId: v.id("orders"),
    status: orderUserStatusValidator,
  },
  handler: async (ctx, args) => {
    const userId = await getUserId(ctx);
    if (!userId) throw new Error("Not authenticated");

    const [orderUser, order] = await Promise.all([
      ctx.db
        .query("orderUsers")
        .withIndex("by_userId_orderId", (q) =>
          q.eq("userId", userId).eq("orderId", args.orderId),
        )
        .first(),
      args.status === "done" ? ctx.db.get(args.orderId) : Promise.resolve(null),
    ]);

    if (!orderUser) {
      throw new Error("Not a participant in this order");
    }

    if (orderUser.status === args.status) {
      return orderUser._id;
    }

    // Only check peer completion when a non-creator marks themselves done.
    if (args.status !== "done" || !order || order.creatorId === userId) {
      await ctx.db.patch(orderUser._id, { status: args.status });
      return orderUser._id;
    }

    const [, allOrderUsers] = await Promise.all([
      ctx.db.patch(orderUser._id, { status: args.status }),
      ctx.db
        .query("orderUsers")
        .withIndex("by_orderId", (q) => q.eq("orderId", args.orderId))
        .collect(),
    ]);

    // Check if all users are done
    const allDone = allOrderUsers.every((ou) =>
      ou._id === orderUser._id ? true : ou.status === "done",
    );

    if (allDone) {
      await ctx.scheduler.runAfter(0, internal.pushNotifications.sendToUser, {
        userId: order.creatorId,
        title: "Orders Ready!",
        body: `Everyone has finished ordering for ${order.name}`,
        data: { type: "orders_ready", orderId: args.orderId },
      });
    }

    return orderUser._id;
  },
});

// Leave an order (non-creator only, during ordering phase)
export const leaveOrder = mutation({
  args: { orderId: v.id("orders") },
  handler: async (ctx, args) => {
    const userId = await getUserId(ctx);
    if (!userId) throw new Error("Not authenticated");

    const [order, orderUser] = await Promise.all([
      ctx.db.get(args.orderId),
      ctx.db
        .query("orderUsers")
        .withIndex("by_userId_orderId", (q) =>
          q.eq("userId", userId).eq("orderId", args.orderId),
        )
        .first(),
    ]);
    if (!order) throw new Error("Order not found");
    if (order.status !== "active" && order.status !== "created") {
      throw new Error("Order is no longer active");
    }
    if (order.paused) throw new Error("Cannot leave after the run has started");
    if (order.creatorId === userId) {
      throw new Error("The creator cannot leave the order");
    }
    if (!orderUser) throw new Error("Not a participant in this order");

    // Delete all user's order items and the orderUser record in parallel
    const userItems = await ctx.db
      .query("orderItems")
      .withIndex("by_orderUserId", (q) => q.eq("orderUserId", orderUser._id))
      .collect();
    await Promise.all([
      ...userItems.map((item) => ctx.db.delete(item._id)),
      ctx.db.delete(orderUser._id),
    ]);
  },
});

// Remove a participant from an order (creator only, during ordering phase)
export const removeFromOrder = mutation({
  args: {
    orderId: v.id("orders"),
    targetUserId: v.id("users"),
  },
  handler: async (ctx, args) => {
    const userId = await getUserId(ctx);
    if (!userId) throw new Error("Not authenticated");

    const [order, targetOrderUser] = await Promise.all([
      ctx.db.get(args.orderId),
      ctx.db
        .query("orderUsers")
        .withIndex("by_userId_orderId", (q) =>
          q.eq("userId", args.targetUserId).eq("orderId", args.orderId),
        )
        .first(),
    ]);
    if (!order) throw new Error("Order not found");
    if (order.status !== "active" && order.status !== "created") {
      throw new Error("Order is no longer active");
    }
    if (order.paused)
      throw new Error("Cannot remove members after the run has started");
    if (order.creatorId !== userId) {
      throw new Error("Only the creator can remove participants");
    }
    if (args.targetUserId === order.creatorId) {
      throw new Error("Cannot remove the creator from the order");
    }
    if (!targetOrderUser)
      throw new Error("User is not a participant in this order");

    await removeGuest(ctx, targetOrderUser._id, targetOrderUser.userId);
    // Delete all target user's order items, the orderUser record, and schedule notification in parallel
    const userItems = await ctx.db
      .query("orderItems")
      .withIndex("by_orderUserId", (q) =>
        q.eq("orderUserId", targetOrderUser._id),
      )
      .collect();
    await Promise.all([
      ...userItems.map((item) => ctx.db.delete(item._id)),
      ctx.db.delete(targetOrderUser._id),
      ctx.scheduler.runAfter(0, internal.pushNotifications.sendToUser, {
        userId: args.targetUserId,
        title: "Removed from Order",
        body: `You were removed from the order "${order.name}"`,
        data: { type: "removed_from_order", orderId: args.orderId },
      }),
    ]);
  },
});
