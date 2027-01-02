import { paginationOptsValidator } from "convex/server";
import { splitBill } from "../packages/shared/equal-split";
import { v } from "convex/values";
import {
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { getUserId } from "./authHelper";
import { createDocLoader } from "./lib/db";
import { orderStatusValidator } from "./schema";

type DbReadCtx = QueryCtx | MutationCtx;

import { isGuestUser } from "./lib/guestAccess";

function buildUserName(firstName?: string, lastName?: string, email?: string) {
  const name = [firstName, lastName].filter(Boolean).join(" ").trim();
  return name || email || "Unknown User";
}

function normalizeLocationNames(locationNames: string[]) {
  const seen = new Set<string>();
  const normalized: string[] = [];

  for (const rawName of locationNames) {
    const name = rawName.trim();
    if (!name) {
      continue;
    }

    const dedupeKey = name.toLowerCase();
    if (seen.has(dedupeKey)) {
      continue;
    }

    seen.add(dedupeKey);
    normalized.push(name);
  }

  return normalized;
}

async function getOrderLocationsForOrder(
  ctx: DbReadCtx,
  orderId: Id<"orders">,
): Promise<Doc<"orderLocations">[]> {
  const orderLocations = await ctx.db
    .query("orderLocations")
    .withIndex("by_orderId", (q) => q.eq("orderId", orderId))
    .collect();

  if (orderLocations.length <= 1) {
    return orderLocations;
  }

  return [...orderLocations].sort(
    (left, right) => left._creationTime - right._creationTime,
  );
}

async function getOrderItemListsForOrder(
  ctx: DbReadCtx,
  orderLocations: Doc<"orderLocations">[],
  orderUsers: Doc<"orderUsers">[],
): Promise<Doc<"orderItems">[][]> {
  if (orderLocations.length === 0 || orderUsers.length === 0) {
    return [];
  }

  if (orderLocations.length <= orderUsers.length) {
    return Promise.all(
      orderLocations.map((orderLocation) =>
        ctx.db
          .query("orderItems")
          .withIndex("by_orderLocationId", (q) =>
            q.eq("orderLocationId", orderLocation._id),
          )
          .collect(),
      ),
    );
  }

  return Promise.all(
    orderUsers.map((orderUser) =>
      ctx.db
        .query("orderItems")
        .withIndex("by_orderUserId", (q) => q.eq("orderUserId", orderUser._id))
        .collect(),
    ),
  );
}

async function countLinesForOrder(
  ctx: DbReadCtx,
  orderLocations: Doc<"orderLocations">[],
  orderUsers: Doc<"orderUsers">[],
): Promise<number> {
  const itemLists = await getOrderItemListsForOrder(
    ctx,
    orderLocations,
    orderUsers,
  );

  let totalLines = 0;
  for (const items of itemLists) {
    totalLines += items.length;
  }
  return totalLines;
}

async function hasAnyLineForOrder(
  ctx: DbReadCtx,
  orderLocations: Doc<"orderLocations">[],
  orderUsers: Doc<"orderUsers">[],
): Promise<boolean> {
  if (orderLocations.length === 0 || orderUsers.length === 0) {
    return false;
  }

  const firstItems =
    orderLocations.length <= orderUsers.length
      ? await Promise.all(
          orderLocations.map((orderLocation) =>
            ctx.db
              .query("orderItems")
              .withIndex("by_orderLocationId", (q) =>
                q.eq("orderLocationId", orderLocation._id),
              )
              .first(),
          ),
        )
      : await Promise.all(
          orderUsers.map((orderUser) =>
            ctx.db
              .query("orderItems")
              .withIndex("by_orderUserId", (q) =>
                q.eq("orderUserId", orderUser._id),
              )
              .first(),
          ),
        );

  return firstItems.some((item) => item !== null);
}

export const getWithDetails = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getUserId(ctx);
    if (!userId) return [];

    const userOrderUsers = await ctx.db
      .query("orderUsers")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .collect();

    if (userOrderUsers.length === 0) return [];

    const userLoader = createDocLoader<"users">(ctx);

    const results = await Promise.all(
      userOrderUsers.map(async (userOrderUser) => {
        const [order, orderUsers, orderLocations] = await Promise.all([
          ctx.db.get(userOrderUser.orderId),
          ctx.db
            .query("orderUsers")
            .withIndex("by_orderId", (q) =>
              q.eq("orderId", userOrderUser.orderId),
            )
            .collect(),
          getOrderLocationsForOrder(ctx, userOrderUser.orderId),
        ]);
        if (!order) return null;

        const [enrichedOrderUsers, itemsCount] = await Promise.all([
          Promise.all(
            orderUsers.map(async (orderUser) => {
              const user = await userLoader.get(orderUser.userId);
              return {
                id: orderUser._id,
                userId: orderUser.userId,
                orderId: orderUser.orderId,
                status: orderUser.status,
                settlementStatus: orderUser.settlementStatus,
                amountOwed: orderUser.amountOwed,
                isGuest: isGuestUser(user),
                createdAt: orderUser._creationTime,
                user: user
                  ? {
                      firstName: user.firstName,
                      lastName: user.lastName,
                      avatarUrl: user.avatarUrl,
                    }
                  : null,
              };
            }),
          ),
          countLinesForOrder(ctx, orderLocations, orderUsers),
        ]);

        return {
          order: {
            id: order._id,
            name: order.name,
            creatorId: order.creatorId,
            comments: order.comments,
            status: order.status,
            paused: order.paused,
            createdAt: order._creationTime,
          },
          orderUsers: enrichedOrderUsers,
          orderLocations: orderLocations.map((orderLocation) => ({
            id: orderLocation._id,
            name: orderLocation.name,
            createdAt: orderLocation._creationTime,
          })),
          itemsCount,
          peopleCount: orderUsers.length,
        };
      }),
    );

    return results
      .filter((result) => result !== null)
      .sort((left, right) => right.order.createdAt - left.order.createdAt);
  },
});

export const get = query({
  args: { orderId: v.id("orders") },
  handler: async (ctx, args) => {
    const userId = await getUserId(ctx);
    if (!userId) return null;

    const [order, orderUsers, orderLocations] = await Promise.all([
      ctx.db.get(args.orderId),
      ctx.db
        .query("orderUsers")
        .withIndex("by_orderId", (q) => q.eq("orderId", args.orderId))
        .collect(),
      getOrderLocationsForOrder(ctx, args.orderId),
    ]);

    if (!order) return null;

    if (!orderUsers.some((orderUser) => orderUser.userId === userId)) {
      return null;
    }

    const userLoader = createDocLoader<"users">(ctx);
    const connectedAccountCache = new Map<
      Id<"users">,
      Promise<Doc<"connectedAccounts"> | null>
    >();
    const getConnectedAccount = (participantUserId: Id<"users">) => {
      const cached = connectedAccountCache.get(participantUserId);
      if (cached) return cached;
      const promise = ctx.db
        .query("connectedAccounts")
        .withIndex("by_userId", (q) => q.eq("userId", participantUserId))
        .first();
      connectedAccountCache.set(participantUserId, promise);
      return promise;
    };

    // Fetch all order items along whichever dimension has fewer index lookups
    // and compute both totalItems and per-user item counts in a single pass.
    const [orderItemLists, enrichedUserMetadata] = await Promise.all([
      getOrderItemListsForOrder(ctx, orderLocations, orderUsers),
      Promise.all(
        orderUsers.map(async (orderUser) => {
          const user = await userLoader.get(orderUser.userId);
          const connectedAccount = isGuestUser(user)
            ? null
            : await getConnectedAccount(orderUser.userId);
          return { orderUser, user, connectedAccount };
        }),
      ),
    ]);

    let totalItems = 0;
    const itemCountByOrderUserId = new Map<Id<"orderUsers">, number>();
    for (const items of orderItemLists) {
      totalItems += items.length;
      for (const item of items) {
        itemCountByOrderUserId.set(
          item.orderUserId,
          (itemCountByOrderUserId.get(item.orderUserId) ?? 0) + 1,
        );
      }
    }

    const enrichedOrderUsers = enrichedUserMetadata.map(
      ({ orderUser, user, connectedAccount }) => ({
        id: orderUser._id,
        userId: orderUser.userId,
        orderId: orderUser.orderId,
        status: orderUser.status,
        amountOwed: orderUser.amountOwed,
        itemCount: itemCountByOrderUserId.get(orderUser._id) ?? 0,
        isCreator: orderUser.userId === order.creatorId,
        isGuest: isGuestUser(user),
        hasStripePaymentsEnabled: isGuestUser(user)
          ? false
          : (connectedAccount?.chargesEnabled ?? false),
        createdAt: orderUser._creationTime,
        user: user
          ? {
              firstName: user.firstName,
              lastName: user.lastName,
              avatarUrl: user.avatarUrl,
            }
          : null,
      }),
    );

    enrichedOrderUsers.sort((left, right) => {
      if (left.isCreator) return -1;
      if (right.isCreator) return 1;
      const leftName = `${left.user?.firstName || ""} ${left.user?.lastName || ""}`;
      const rightName = `${right.user?.firstName || ""} ${right.user?.lastName || ""}`;
      return leftName.localeCompare(rightName);
    });

    const doneCount = orderUsers.filter(
      (orderUser) => orderUser.status === "done",
    ).length;

    return {
      count: totalItems,
      priced:
        totalItems > 0 &&
        orderItemLists.every((items) =>
          items.every((item) => item.priceInCents !== undefined),
        ),
      orderUsers: enrichedOrderUsers,
      completionStats: {
        done: doneCount,
        total: orderUsers.length,
        allDone: doneCount === orderUsers.length,
      },
      order: {
        id: order._id,
        name: order.name,
        creatorId: order.creatorId,
        comments: order.comments,
        status: order.status,
        paused: order.paused,
        hasPausedAiSummary: Boolean(order.pausedAiSummary),
        createdAt: order._creationTime,
      },
      orderLocations: orderLocations.map((orderLocation) => ({
        id: orderLocation._id,
        orderId: orderLocation.orderId,
        name: orderLocation.name,
        createdAt: orderLocation._creationTime,
      })),
    };
  },
});

export const transferRunner = mutation({
  args: {
    orderId: v.id("orders"),
    newCreatorId: v.id("users"),
  },
  handler: async (ctx, args) => {
    const userId = await getUserId(ctx);
    if (!userId) throw new Error("Not authenticated");

    const [order, orderUsers] = await Promise.all([
      ctx.db.get(args.orderId),
      ctx.db
        .query("orderUsers")
        .withIndex("by_orderId", (q) => q.eq("orderId", args.orderId))
        .collect(),
    ]);
    if (!order) throw new Error("Order not found");
    if (order.creatorId !== userId) {
      throw new Error("Only the current runner can transfer this order");
    }
    if (order.status !== "active" && order.status !== "created") {
      throw new Error("Only active orders can be transferred");
    }
    if (order.paused) {
      throw new Error("Transfer the runner before the run starts");
    }
    if (args.newCreatorId === order.creatorId) {
      throw new Error("This person is already the runner");
    }

    const nextRunner = orderUsers.find(
      (orderUser) => orderUser.userId === args.newCreatorId,
    );
    if (!nextRunner) {
      throw new Error("The new runner must already be part of this order");
    }

    const [previousRunner, nextRunnerUser] = await Promise.all([
      ctx.db.get(userId),
      ctx.db.get(args.newCreatorId),
    ]);
    if (!nextRunnerUser || isGuestUser(nextRunnerUser)) {
      throw new Error("Guest participants cannot become the runner");
    }

    await ctx.db.patch(args.orderId, { creatorId: args.newCreatorId });

    const nextRunnerName = buildUserName(
      nextRunnerUser.firstName,
      nextRunnerUser.lastName,
      nextRunnerUser.email,
    );
    const previousRunnerName = buildUserName(
      previousRunner?.firstName,
      previousRunner?.lastName,
      previousRunner?.email,
    );

    const otherParticipantCandidates = orderUsers
      .map((orderUser) => orderUser.userId)
      .filter(
        (participantId) =>
          participantId !== userId && participantId !== args.newCreatorId,
      );

    const otherParticipantDocs = await Promise.all(
      otherParticipantCandidates.map((participantId) =>
        ctx.db.get(participantId),
      ),
    );
    const otherParticipantIds = otherParticipantCandidates.filter(
      (_participantId, index) => {
        const participant = otherParticipantDocs[index];
        return participant !== null && !isGuestUser(participant);
      },
    );

    const notifications = [
      ctx.scheduler.runAfter(0, internal.pushNotifications.sendToUser, {
        userId: args.newCreatorId,
        title: "You're the New Runner",
        body: `You are now the runner for ${order.name}.`,
        data: { type: "runner_transferred", orderId: args.orderId },
      }),
    ];

    if (otherParticipantIds.length > 0) {
      notifications.push(
        ctx.scheduler.runAfter(0, internal.pushNotifications.sendToUsers, {
          userIds: otherParticipantIds,
          title: "Runner Updated",
          body: `${nextRunnerName} is now the runner for ${order.name}.`,
          data: { type: "runner_transferred", orderId: args.orderId },
        }),
      );
    }

    await Promise.all(notifications);

    return {
      orderId: args.orderId,
      previousRunnerName,
      nextRunnerName,
    };
  },
});

export const hasCurrentUserCreatedOrder = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getUserId(ctx);
    if (!userId) return false;

    const user = await ctx.db.get(userId);
    if (user?.hasCreatedOrder) return true;

    const createdOrder = await ctx.db
      .query("orders")
      .withIndex("by_creatorId", (q) => q.eq("creatorId", userId))
      .first();

    return createdOrder !== null;
  },
});

export const create = mutation({
  args: {
    name: v.string(),
    comments: v.optional(v.string()),
    locationNames: v.array(v.string()),
    friendIds: v.array(v.id("users")),
  },
  handler: async (ctx, args) => {
    const userId = await getUserId(ctx);
    if (!userId) throw new Error("Not authenticated");

    const normalizedLocationNames = normalizeLocationNames(args.locationNames);
    if (normalizedLocationNames.length === 0) {
      throw new Error("At least one location is required");
    }

    const candidateFriendIds = [
      ...new Set(args.friendIds.filter((id) => id !== userId)),
    ];

    const [creator, ...candidateFriends] = await Promise.all([
      ctx.db.get(userId),
      ...candidateFriendIds.map((friendId) => ctx.db.get(friendId)),
    ]);

    const uniqueFriendIds = candidateFriendIds.filter((_friendId, index) => {
      const friend = candidateFriends[index];
      return friend !== null && !isGuestUser(friend);
    });

    const orderId = await ctx.db.insert("orders", {
      name: args.name,
      creatorId: userId,
      comments: args.comments,
      status: "active",
      paused: false,
    });

    const writes: Promise<unknown>[] = [
      ...normalizedLocationNames.map((locationName) =>
        ctx.db.insert("orderLocations", {
          orderId,
          name: locationName,
        }),
      ),
      ctx.db.insert("orderUsers", {
        userId,
        orderId,
        status: "ordering",
        settlementStatus: "unpaid",
        amountOwed: 0n,
      }),
      ...uniqueFriendIds.map((friendId) =>
        ctx.db.insert("orderUsers", {
          userId: friendId,
          orderId,
          status: "ordering",
          settlementStatus: "unpaid",
          amountOwed: 0n,
        }),
      ),
    ];

    // Avoid patching the user document on every subsequent run creation.
    if (creator && !creator.hasCreatedOrder) {
      writes.push(ctx.db.patch(userId, { hasCreatedOrder: true }));
    }

    await Promise.all(writes);

    if (uniqueFriendIds.length > 0) {
      const creatorName = creator?.firstName || "Someone";

      await ctx.scheduler.runAfter(0, internal.pushNotifications.sendToUsers, {
        userIds: uniqueFriendIds,
        title: "Group Order Started",
        body: `A group order started with ${creatorName}`,
        data: { type: "group_order", orderId },
      });
    }

    return orderId;
  },
});

export const update = mutation({
  args: {
    orderId: v.id("orders"),
    name: v.optional(v.string()),
    comments: v.optional(v.string()),
    status: v.optional(orderStatusValidator),
    paused: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const userId = await getUserId(ctx);
    if (!userId) throw new Error("Not authenticated");

    const order = await ctx.db.get(args.orderId);
    if (!order) throw new Error("Order not found");
    if (order.creatorId !== userId) {
      throw new Error("Not authorized");
    }

    const updates: Partial<
      Pick<
        Doc<"orders">,
        "name" | "comments" | "status" | "paused" | "pausedAiSummary"
      >
    > = {};
    if (args.name !== undefined && args.name !== order.name) {
      updates.name = args.name;
    }
    if (args.comments !== undefined && args.comments !== order.comments) {
      updates.comments = args.comments;
    }
    if (args.status !== undefined && args.status !== order.status) {
      updates.status = args.status;
    }

    const isStartingRun = args.paused === true && !order.paused;
    let creator: Doc<"users"> | null = null;
    let orderUsers: Doc<"orderUsers">[] = [];

    if (isStartingRun) {
      const [orderLocations, fetchedOrderUsers, fetchedCreator] =
        await Promise.all([
          ctx.db
            .query("orderLocations")
            .withIndex("by_orderId", (q) => q.eq("orderId", args.orderId))
            .collect(),
          ctx.db
            .query("orderUsers")
            .withIndex("by_orderId", (q) => q.eq("orderId", args.orderId))
            .collect(),
          ctx.db.get(userId),
        ]);
      const hasItems = await hasAnyLineForOrder(
        ctx,
        orderLocations,
        fetchedOrderUsers,
      );
      if (!hasItems) {
        throw new Error("Add at least one item before starting the run");
      }
      creator = fetchedCreator;
      orderUsers = fetchedOrderUsers;
    }

    if (args.paused !== undefined && args.paused !== order.paused) {
      updates.paused = args.paused;
    }
    if (args.paused === false && order.pausedAiSummary !== undefined) {
      updates.pausedAiSummary = undefined;
    }

    const actions: Promise<unknown>[] = [];
    if (Object.keys(updates).length > 0) {
      actions.push(ctx.db.patch(args.orderId, updates));
    }

    if (isStartingRun) {
      const creatorName = creator?.firstName || "Someone";
      const orderName = updates.name ?? order.name ?? "the order";
      const candidateMemberIds = orderUsers
        .map((orderUser) => orderUser.userId)
        .filter((memberId) => memberId !== userId);

      const memberDocs = await Promise.all(
        candidateMemberIds.map((memberId) => ctx.db.get(memberId)),
      );
      const memberUserIds = candidateMemberIds.filter((_memberId, index) => {
        const member = memberDocs[index];
        return member !== null && !isGuestUser(member);
      });

      if (memberUserIds.length > 0) {
        actions.push(
          ctx.scheduler.runAfter(0, internal.pushNotifications.sendToUsers, {
            userIds: memberUserIds,
            title: "Run Started!",
            body: `${creatorName} is heading out for ${orderName}`,
            data: { type: "run_started", orderId: args.orderId },
          }),
        );
      }
    }

    if (actions.length > 0) {
      await Promise.all(actions);
    }

    return args.orderId;
  },
});

export const getActiveOrders = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getUserId(ctx);
    if (!userId) return [];

    const userOrderUsers = await ctx.db
      .query("orderUsers")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .collect();

    if (userOrderUsers.length === 0) return [];

    const orders = await Promise.all(
      userOrderUsers.map((userOrderUser) => ctx.db.get(userOrderUser.orderId)),
    );

    const activeOrders = orders.filter(
      (order): order is Doc<"orders"> =>
        order !== null &&
        (order.status === "active" || order.status === "created"),
    );

    if (activeOrders.length === 0) return [];

    const userLoader = createDocLoader<"users">(ctx);

    const results = await Promise.all(
      activeOrders.map(async (order) => {
        const orderUsers = await ctx.db
          .query("orderUsers")
          .withIndex("by_orderId", (q) => q.eq("orderId", order._id))
          .collect();

        const enrichedOrderUsers = await Promise.all(
          orderUsers.map(async (orderUser) => {
            const user = await userLoader.get(orderUser.userId);
            return {
              id: orderUser._id,
              firstName: user?.firstName,
              lastName: user?.lastName,
              avatarUrl: user?.avatarUrl,
            };
          }),
        );

        return {
          id: order._id,
          name: order.name,
          comments: order.comments,
          status: order.status,
          paused: order.paused,
          createdAt: order._creationTime,
          orderUsers: enrichedOrderUsers,
        };
      }),
    );

    return results.sort((left, right) => right.createdAt - left.createdAt);
  },
});

export const getPastOrders = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const userId = await getUserId(ctx);
    if (!userId) return [];

    const limit = args.limit ?? 5;
    if (limit <= 0) return [];

    const userOrderUsers = await ctx.db
      .query("orderUsers")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .collect();

    if (userOrderUsers.length === 0) return [];

    // Fetch orders first so we can filter, sort, and slice to `limit` BEFORE
    // reading orderUsers, user profiles, locations, and items.
    const orderPairs = await Promise.all(
      userOrderUsers.map(async (userOrderUser) => ({
        userOrderUser,
        order: await ctx.db.get(userOrderUser.orderId),
      })),
    );

    const topCompleted = orderPairs
      .filter(
        (
          pair,
        ): pair is {
          userOrderUser: Doc<"orderUsers">;
          order: Doc<"orders">;
        } => pair.order !== null && pair.order.status === "completed",
      )
      .sort(
        (left, right) => right.order._creationTime - left.order._creationTime,
      )
      .slice(0, limit);

    if (topCompleted.length === 0) return [];

    const userLoader = createDocLoader<"users">(ctx);

    return Promise.all(
      topCompleted.map(async ({ userOrderUser, order }) => {
        const [orderUsers, orderLocations] = await Promise.all([
          ctx.db
            .query("orderUsers")
            .withIndex("by_orderId", (q) => q.eq("orderId", order._id))
            .collect(),
          getOrderLocationsForOrder(ctx, order._id),
        ]);

        const [enrichedOrderUsers, itemsCount] = await Promise.all([
          Promise.all(
            orderUsers.map(async (orderUser) => {
              const user = await userLoader.get(orderUser.userId);
              return {
                id: orderUser._id,
                userId: orderUser.userId,
                firstName: user?.firstName,
                lastName: user?.lastName,
                avatarUrl: user?.avatarUrl,
                isGuest: isGuestUser(user),
              };
            }),
          ),
          countLinesForOrder(ctx, orderLocations, orderUsers),
        ]);

        return {
          id: order._id,
          name: order.name,
          comments: order.comments,
          status: order.status,
          paused: order.paused,
          createdAt: order._creationTime,
          creatorId: order.creatorId,
          orderUsers: enrichedOrderUsers,
          orderLocations: orderLocations.map((orderLocation) => ({
            id: orderLocation._id,
            name: orderLocation.name,
          })),
          itemsCount,
          userAmount: userOrderUser.amountOwed,
        };
      }),
    );
  },
});

export const getSettlementSummary = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getUserId(ctx);
    if (!userId) return null;

    const [userOrderUsers, createdOrders] = await Promise.all([
      ctx.db
        .query("orderUsers")
        .withIndex("by_userId", (q) => q.eq("userId", userId))
        .collect(),
      ctx.db
        .query("orders")
        .withIndex("by_creatorId", (q) => q.eq("creatorId", userId))
        .collect(),
    ]);

    if (userOrderUsers.length === 0 && createdOrders.length === 0) {
      return { owedToMe: 0, iOwe: 0 };
    }

    const createdOrderIds = new Set<Id<"orders">>();
    const activeCreatedOrderIds: Id<"orders">[] = [];
    for (const order of createdOrders) {
      createdOrderIds.add(order._id);
      if (order.status !== "cancelled") {
        activeCreatedOrderIds.push(order._id);
      }
    }

    // Only read non-created order docs when the caller has an unsettled non-zero share.
    const candidateOwedOrderUsers = userOrderUsers.filter(
      (userOrderUser) =>
        !createdOrderIds.has(userOrderUser.orderId) &&
        userOrderUser.amountOwed !== 0n &&
        (userOrderUser.settlementStatus === "unpaid" ||
          userOrderUser.settlementStatus === "claimed"),
    );

    const orderLoader = createDocLoader<"orders">(ctx);

    const [candidateOrders, createdOrderUsersLists] = await Promise.all([
      Promise.all(
        candidateOwedOrderUsers.map((userOrderUser) =>
          orderLoader.get(userOrderUser.orderId),
        ),
      ),
      Promise.all(
        activeCreatedOrderIds.map((orderId) =>
          ctx.db
            .query("orderUsers")
            .withIndex("by_orderId", (q) => q.eq("orderId", orderId))
            .collect(),
        ),
      ),
    ]);

    let iOwe = 0n;
    for (let i = 0; i < candidateOwedOrderUsers.length; i++) {
      const order = candidateOrders[i];
      if (!order || order.status === "cancelled") continue;
      iOwe += candidateOwedOrderUsers[i].amountOwed;
    }

    let owedToMe = 0n;
    for (const allOrderUsers of createdOrderUsersLists) {
      for (const orderUser of allOrderUsers) {
        if (orderUser.userId === userId) continue;
        if (
          orderUser.settlementStatus !== "confirmed" &&
          orderUser.settlementStatus !== "settled_in_person"
        ) {
          owedToMe += orderUser.amountOwed;
        }
      }
    }

    return {
      owedToMe: Number(owedToMe),
      iOwe: Number(iOwe),
    };
  },
});

export const getOutstandingDebts = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getUserId(ctx);
    if (!userId) return [];

    // Use the by_creatorId index directly so we never read orders where the
    // caller was only a participant.
    const createdOrders = await ctx.db
      .query("orders")
      .withIndex("by_creatorId", (q) => q.eq("creatorId", userId))
      .collect();

    const activeCreatedOrders = createdOrders.filter(
      (order) => order.status !== "cancelled",
    );
    if (activeCreatedOrders.length === 0) return [];

    const orderUsersLists = await Promise.all(
      activeCreatedOrders.map((order) =>
        ctx.db
          .query("orderUsers")
          .withIndex("by_orderId", (q) => q.eq("orderId", order._id))
          .collect(),
      ),
    );

    const unsettledEntries: Array<{
      order: Doc<"orders">;
      orderUser: Doc<"orderUsers">;
    }> = [];

    for (let i = 0; i < activeCreatedOrders.length; i++) {
      const order = activeCreatedOrders[i];
      for (const orderUser of orderUsersLists[i]) {
        if (orderUser.userId === userId) continue;
        if (
          orderUser.settlementStatus === "confirmed" ||
          orderUser.settlementStatus === "settled_in_person"
        ) {
          continue;
        }
        if (orderUser.amountOwed <= 0n) continue;
        unsettledEntries.push({ order, orderUser });
      }
    }

    if (unsettledEntries.length === 0) return [];

    const userLoader = createDocLoader<"users">(ctx);

    const debts = await Promise.all(
      unsettledEntries.map(async ({ order, orderUser }) => {
        const user = await userLoader.get(orderUser.userId);
        return {
          orderId: order._id,
          orderName: order.name,
          userId: orderUser.userId,
          firstName: user?.firstName ?? "",
          lastName: user?.lastName ?? "",
          avatarUrl: user?.avatarUrl ?? null,
          amountOwed: Number(orderUser.amountOwed),
        };
      }),
    );

    return debts.sort((left, right) => right.amountOwed - left.amountOwed);
  },
});

export const getOutstandingPayments = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getUserId(ctx);
    if (!userId) return [];

    const userOrderUsers = await ctx.db
      .query("orderUsers")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .collect();

    // Filter out zero-balance and settled rows BEFORE reading orders/creators.
    const candidateOrderUsers = userOrderUsers.filter(
      (userOrderUser) =>
        userOrderUser.amountOwed > 0n &&
        (userOrderUser.settlementStatus === "unpaid" ||
          userOrderUser.settlementStatus === "claimed"),
    );

    if (candidateOrderUsers.length === 0) return [];

    const orderPairs = await Promise.all(
      candidateOrderUsers.map(async (userOrderUser) => ({
        userOrderUser,
        order: await ctx.db.get(userOrderUser.orderId),
      })),
    );

    const eligiblePairs = orderPairs.filter(
      (
        pair,
      ): pair is {
        userOrderUser: Doc<"orderUsers">;
        order: Doc<"orders">;
      } =>
        pair.order !== null &&
        pair.order.status !== "cancelled" &&
        pair.order.creatorId !== userId,
    );

    if (eligiblePairs.length === 0) return [];

    const userLoader = createDocLoader<"users">(ctx);

    const payments = await Promise.all(
      eligiblePairs.map(async ({ userOrderUser, order }) => {
        const creator = await userLoader.get(order.creatorId);
        return {
          orderId: order._id,
          orderName: order.name,
          creatorId: order.creatorId,
          creatorFirstName: creator?.firstName ?? "",
          creatorLastName: creator?.lastName ?? "",
          creatorAvatarUrl: creator?.avatarUrl ?? null,
          amountOwed: Number(userOrderUser.amountOwed),
        };
      }),
    );

    return payments.sort((left, right) => right.amountOwed - left.amountOwed);
  },
});

export const getCompletedOrderDetails = query({
  args: { orderId: v.id("orders") },
  handler: async (ctx, args) => {
    const userId = await getUserId(ctx);
    if (!userId) return null;

    const [order, orderUsers, orderLocations] = await Promise.all([
      ctx.db.get(args.orderId),
      ctx.db
        .query("orderUsers")
        .withIndex("by_orderId", (q) => q.eq("orderId", args.orderId))
        .collect(),
      getOrderLocationsForOrder(ctx, args.orderId),
    ]);

    if (!order || order.status !== "completed") return null;

    const callerOrderUser = orderUsers.find(
      (orderUser) => orderUser.userId === userId,
    );
    if (!callerOrderUser) {
      return null;
    }

    const isCreator = order.creatorId === userId;
    const locationById = new Map(
      orderLocations.map((orderLocation) => [orderLocation._id, orderLocation]),
    );

    const userLoader = createDocLoader<"users">(ctx);
    const itemsByOrderUserId = new Map<Id<"orderUsers">, Doc<"orderItems">[]>();
    const [participantUsers, allItemLists] = await Promise.all([
      Promise.all(
        orderUsers.map((orderUser) => userLoader.get(orderUser.userId)),
      ),
      getOrderItemListsForOrder(ctx, orderLocations, orderUsers),
    ]);

    for (const itemList of allItemLists) {
      for (const item of itemList) {
        const existing = itemsByOrderUserId.get(item.orderUserId);
        if (existing) {
          existing.push(item);
        } else {
          itemsByOrderUserId.set(item.orderUserId, [item]);
        }
      }
    }

    let totalItems = 0;
    let totalAmount = 0n;

    const participants = orderUsers.map((orderUser, index) => {
      const user = participantUsers[index];
      const userItems = itemsByOrderUserId.get(orderUser._id) ?? [];

      const items = [...userItems]
        .sort((left, right) => {
          const leftLocation =
            locationById.get(left.orderLocationId)?._creationTime ?? 0;
          const rightLocation =
            locationById.get(right.orderLocationId)?._creationTime ?? 0;
          return (
            leftLocation - rightLocation || left.sortOrder - right.sortOrder
          );
        })
        .map((orderItem) => ({
          id: orderItem._id,
          text: orderItem.text,
          locationName:
            locationById.get(orderItem.orderLocationId)?.name ??
            "Unknown Location",
          priceInCents:
            orderItem.priceInCents !== undefined
              ? Number(orderItem.priceInCents)
              : null,
        }));

      totalItems += items.length;
      totalAmount += orderUser.amountOwed;

      return {
        orderUserId: orderUser._id,
        userId: orderUser.userId,
        firstName: user?.firstName ?? "",
        lastName: user?.lastName ?? "",
        avatarUrl: user?.avatarUrl ?? null,
        isGuest: isGuestUser(user),
        isCreator: orderUser.userId === order.creatorId,
        items,
        itemCount: items.length,
        amountOwed: Number(orderUser.amountOwed),
        settlementStatus: orderUser.settlementStatus,
      };
    });

    participants.sort((left, right) => {
      if (left.isCreator) return -1;
      if (right.isCreator) return 1;
      return `${left.firstName} ${left.lastName}`.localeCompare(
        `${right.firstName} ${right.lastName}`,
      );
    });

    return {
      order: {
        id: order._id,
        name: order.name,
        createdAt: order._creationTime,
        status: order.status,
        equalSplit: order.equalSplit ?? false,
      },
      isCreator,
      locations: orderLocations.map((orderLocation) => ({
        id: orderLocation._id,
        name: orderLocation.name,
      })),
      participants,
      callerAmountOwed: Number(callerOrderUser.amountOwed),
      stats: {
        totalItems,
        totalAmount: Number(totalAmount),
        participantCount: orderUsers.length,
      },
    };
  },
});

export const getFrequentGroups = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const userId = await getUserId(ctx);
    if (!userId) return { squads: [] };

    const limit = args.limit ?? 3;
    if (limit <= 0) return { squads: [] };

    const userOrderUsers = await ctx.db
      .query("orderUsers")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .collect();

    if (userOrderUsers.length < 2) return { squads: [] };

    const orderUsersLists = await Promise.all(
      userOrderUsers.map((userOrderUser) =>
        ctx.db
          .query("orderUsers")
          .withIndex("by_orderId", (q) =>
            q.eq("orderId", userOrderUser.orderId),
          )
          .collect(),
      ),
    );

    const userLoader = createDocLoader<"users">(ctx);
    const uniqueCoOrdererIds = new Set<Id<"users">>();
    for (const orderUsers of orderUsersLists) {
      for (const orderUser of orderUsers) {
        if (orderUser.userId !== userId) {
          uniqueCoOrdererIds.add(orderUser.userId);
        }
      }
    }

    const nonGuestCoOrdererIds = new Set<string>();
    await Promise.all(
      [...uniqueCoOrdererIds].map(async (participantId) => {
        const participant = await userLoader.get(participantId);
        if (participant && !isGuestUser(participant)) {
          nonGuestCoOrdererIds.add(participantId as string);
        }
      }),
    );

    const groupOccurrences = new Map<
      string,
      { count: number; orderIds: Id<"orders">[] }
    >();

    for (let i = 0; i < userOrderUsers.length; i++) {
      const userOrderUser = userOrderUsers[i];
      const orderUsers = orderUsersLists[i];

      const coOrdererIds = orderUsers
        .map((orderUser) => orderUser.userId as string)
        .filter((participantId) => nonGuestCoOrdererIds.has(participantId))
        .sort();

      if (coOrdererIds.length < 2) continue;

      const fingerprint = coOrdererIds.join(",");
      const existing = groupOccurrences.get(fingerprint);
      if (existing) {
        existing.count += 1;
        existing.orderIds.push(userOrderUser.orderId);
      } else {
        groupOccurrences.set(fingerprint, {
          count: 1,
          orderIds: [userOrderUser.orderId],
        });
      }
    }

    const topGroups = [...groupOccurrences.entries()]
      .filter(([, data]) => data.count >= 2)
      .sort((left, right) => right[1].count - left[1].count)
      .slice(0, limit);

    if (topGroups.length === 0) return { squads: [] };

    const squads = await Promise.all(
      topGroups.map(async ([fingerprint, data]) => {
        const memberIds = fingerprint.split(",");
        const [rawMembers, rawOrders] = await Promise.all([
          Promise.all(
            memberIds.map(async (memberId) => {
              const user = await userLoader.get(memberId as Id<"users">);
              return user
                ? {
                    id: user._id,
                    firstName: user.firstName,
                    lastName: user.lastName,
                    avatarUrl: user.avatarUrl,
                  }
                : null;
            }),
          ),
          Promise.all(data.orderIds.map((orderId) => ctx.db.get(orderId))),
        ]);

        const members = rawMembers.filter((member) => member !== null);
        const orders = rawOrders
          .filter((order): order is Doc<"orders"> => order !== null)
          .sort((left, right) => right._creationTime - left._creationTime);

        let lastOrderName = "";
        let locationNames: string[] = [];

        if (orders.length > 0) {
          const mostRecent = orders[0];
          lastOrderName = mostRecent.name ?? "";
          const orderLocations = await getOrderLocationsForOrder(
            ctx,
            mostRecent._id,
          );
          locationNames = orderLocations.map(
            (orderLocation) => orderLocation.name,
          );
        }

        return {
          id: fingerprint,
          members,
          orderCount: data.count,
          lastOrderName,
          locationNames,
          memberIds: fingerprint,
        };
      }),
    );

    return { squads };
  },
});

// One transaction so a saved split never appears as an unfinished group order.
export const splitBillWithFriends = mutation({
  args: {
    total: v.int64(),
    friendIds: v.array(v.id("users")),
    guestNames: v.optional(v.array(v.string())),
    name: v.string(),
  },
  handler: async (ctx, { total, friendIds, guestNames = [], name }) => {
    const creatorId = await getUserId(ctx);
    if (!creatorId) throw new Error("Not authenticated");
    const shares = splitBill(total, friendIds.length + guestNames.length + 1);
    if (!shares || name.trim().length > 60) throw new Error("Invalid bill");
    if (new Set([creatorId, ...friendIds]).size !== friendIds.length + 1)
      throw new Error("Duplicate participant");
    const guests = guestNames.map((guest) => guest.trim());
    if (
      guestNames.some((guest) => /\p{Cc}/u.test(guest)) ||
      guests.some((guest) => !guest || guest.length > 40)
    )
      throw new Error("Invalid guest name");
    if (new Set(guests.map((g) => g.toLowerCase())).size !== guests.length)
      throw new Error("Duplicate guest name");
    const friends = await Promise.all(
      friendIds.map(async (friendId) => {
        const link = await ctx.db
          .query("friends")
          .withIndex("by_userId_friendId", (q) =>
            q.eq("userId", creatorId).eq("friendId", friendId),
          )
          .first();
        const friend = link ? await ctx.db.get(friendId) : null;
        return Boolean(friend && !isGuestUser(friend));
      }),
    );
    if (!friends.every(Boolean))
      throw new Error("Select current friends to split this bill");

    const guestIds = await Promise.all(
      guests.map((firstName) =>
        ctx.db.insert("users", {
          email: "",
          firstName,
          lastName: "",
          isGuest: true,
        }),
      ),
    );
    const members = [creatorId, ...friendIds, ...guestIds];
    const orderId = await ctx.db.insert("orders", {
      creatorId,
      name: name.trim() || "Shared bill",
      status: "completed",
      paused: true,
      equalSplit: true,
    });
    const orderLocationId = await ctx.db.insert("orderLocations", {
      orderId,
      name: "Equal split",
      receiptTotalInCents: total,
    });
    await Promise.all(
      members.map(async (userId, index) => {
        const amountOwed = shares[index];
        const orderUserId = await ctx.db.insert("orderUsers", {
          orderId,
          userId,
          status: "done",
          amountOwed,
          settlementStatus: userId === creatorId ? "confirmed" : "unpaid",
        });
        await ctx.db.insert("orderItems", {
          orderLocationId,
          orderUserId,
          sortOrder: index,
          text: "Equal share",
          priceInCents: amountOwed,
        });
      }),
    );
    return orderId;
  },
});

// Page by membership so History never has to load everyone's profiles or items.
export const history = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, { paginationOpts }) => {
    const userId = await getUserId(ctx);
    if (!userId) return { page: [], isDone: true, continueCursor: "" };
    const result = await ctx.db
      .query("orderUsers")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .order("desc")
      .paginate(paginationOpts);
    const orders = await Promise.all(
      result.page.map(async (member) => {
        const order = await ctx.db.get(member.orderId);
        if (order?.status !== "completed") return null;
        return {
          id: order._id,
          name: order.name,
          createdAt: order._creationTime,
          amount: member.amountOwed,
          unpaid:
            order.creatorId !== userId &&
            member.amountOwed > 0n &&
            (member.settlementStatus === "unpaid" ||
              member.settlementStatus === "claimed"),
        };
      }),
    );
    return { ...result, page: orders.filter((order) => order !== null) };
  },
});
