import { v } from "convex/values";
import { query, mutation } from "./_generated/server";
import { internal } from "./_generated/api";
import { getUserId } from "./authHelper";

import { isGuestUser } from "./lib/guestAccess";

// List all friends for the current user
export const list = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getUserId(ctx);
    if (!userId) return [];

    const friendships = await ctx.db
      .query("friends")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .collect();

    // Get friend user details
    const friends = await Promise.all(
      friendships.map(async (f) => {
        const friend = await ctx.db.get(f.friendId);
        if (!friend || isGuestUser(friend)) return null;
        return {
          id: friend._id,
          firstName: friend.firstName,
          lastName: friend.lastName,
          avatarUrl: friend.avatarUrl,
        };
      }),
    );

    return friends.filter((f) => f !== null);
  },
});

// List pending friend requests received by current user
export const listPendingRequests = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getUserId(ctx);
    if (!userId) return [];

    const requests = await ctx.db
      .query("friendRequests")
      .withIndex("by_receiverId", (q) => q.eq("receiverId", userId))
      .collect();

    // Get sender details
    const requestsWithSender = await Promise.all(
      requests.map(async (r) => {
        const sender = await ctx.db.get(r.senderId);
        return {
          id: r._id,
          sender:
            sender && !isGuestUser(sender)
              ? {
                  id: sender._id,
                  firstName: sender.firstName,
                  lastName: sender.lastName,
                  avatarUrl: sender.avatarUrl,
                }
              : null,
          createdAt: r._creationTime,
        };
      }),
    );

    return requestsWithSender.filter((r) => r.sender !== null);
  },
});

// List pending friend requests sent by current user
export const listSentRequests = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getUserId(ctx);
    if (!userId) return [];

    const requests = await ctx.db
      .query("friendRequests")
      .withIndex("by_senderId", (q) => q.eq("senderId", userId))
      .collect();

    // Get receiver details
    const requestsWithReceiver = await Promise.all(
      requests.map(async (r) => {
        const receiver = await ctx.db.get(r.receiverId);
        return {
          id: r._id,
          receiver:
            receiver && !isGuestUser(receiver)
              ? {
                  id: receiver._id,
                  firstName: receiver.firstName,
                  lastName: receiver.lastName,
                  avatarUrl: receiver.avatarUrl,
                }
              : null,
          createdAt: r._creationTime,
        };
      }),
    );

    return requestsWithReceiver.filter((r) => r.receiver !== null);
  },
});

// Send a friend request
export const sendRequest = mutation({
  args: { receiverId: v.id("users") },
  handler: async (ctx, args) => {
    const userId = await getUserId(ctx);
    if (!userId) throw new Error("Not authenticated");

    if (userId === args.receiverId) {
      throw new Error("Cannot send friend request to yourself");
    }

    const [sender, receiver] = await Promise.all([
      ctx.db.get(userId),
      ctx.db.get(args.receiverId),
    ]);

    if (!sender || isGuestUser(sender)) {
      throw new Error("Not authenticated");
    }

    if (!receiver || isGuestUser(receiver)) {
      throw new Error("User not found");
    }

    // Check existing request, reverse request, and friendship in parallel
    const [existingRequest, reverseRequest, existingFriendship] =
      await Promise.all([
        ctx.db
          .query("friendRequests")
          .withIndex("by_senderId_receiverId", (q) =>
            q.eq("senderId", userId).eq("receiverId", args.receiverId),
          )
          .first(),
        ctx.db
          .query("friendRequests")
          .withIndex("by_senderId_receiverId", (q) =>
            q.eq("senderId", args.receiverId).eq("receiverId", userId),
          )
          .first(),
        ctx.db
          .query("friends")
          .withIndex("by_userId_friendId", (q) =>
            q.eq("userId", userId).eq("friendId", args.receiverId),
          )
          .first(),
      ]);

    if (existingRequest) {
      throw new Error("Friend request already sent");
    }

    if (reverseRequest) {
      // Auto-accept: delete the request and create bidirectional friendship
      await Promise.all([
        ctx.db.delete(reverseRequest._id),
        ctx.db.insert("friends", {
          userId: reverseRequest.senderId,
          friendId: reverseRequest.receiverId,
        }),
        ctx.db.insert("friends", {
          userId: reverseRequest.receiverId,
          friendId: reverseRequest.senderId,
        }),
      ]);

      return reverseRequest._id;
    }

    if (existingFriendship) {
      throw new Error("Already friends");
    }

    const requestId = await ctx.db.insert("friendRequests", {
      senderId: userId,
      receiverId: args.receiverId,
    });

    // Send push notification to receiver
    const senderName = `${sender.firstName} ${sender.lastName}`;

    await ctx.scheduler.runAfter(0, internal.pushNotifications.sendToUser, {
      userId: args.receiverId,
      title: "New Friend Request",
      body: `${senderName} requested to friend you`,
      data: { type: "friend_request", senderId: userId },
    });

    return requestId;
  },
});

// Accept a friend request
export const acceptRequest = mutation({
  args: { requestId: v.id("friendRequests") },
  handler: async (ctx, args) => {
    const userId = await getUserId(ctx);
    if (!userId) throw new Error("Not authenticated");

    const request = await ctx.db.get(args.requestId);
    if (!request) throw new Error("Request not found");
    if (request.receiverId !== userId) throw new Error("Not authorized");

    const [sender, receiver] = await Promise.all([
      ctx.db.get(request.senderId),
      ctx.db.get(request.receiverId),
    ]);
    if (!sender || isGuestUser(sender) || !receiver || isGuestUser(receiver)) {
      throw new Error("Cannot accept friend request");
    }

    // Delete the request
    await ctx.db.delete(args.requestId);

    // Create bidirectional friendship
    await ctx.db.insert("friends", {
      userId: request.senderId,
      friendId: request.receiverId,
    });
    await ctx.db.insert("friends", {
      userId: request.receiverId,
      friendId: request.senderId,
    });

    return true;
  },
});

// Reject a friend request
export const rejectRequest = mutation({
  args: { requestId: v.id("friendRequests") },
  handler: async (ctx, args) => {
    const userId = await getUserId(ctx);
    if (!userId) throw new Error("Not authenticated");

    const request = await ctx.db.get(args.requestId);
    if (!request) throw new Error("Request not found");
    if (request.receiverId !== userId) throw new Error("Not authorized");

    await ctx.db.delete(args.requestId);
    return true;
  },
});

// Cancel a friend request sent by the current user
export const cancelRequest = mutation({
  args: { requestId: v.id("friendRequests") },
  handler: async (ctx, args) => {
    const userId = await getUserId(ctx);
    if (!userId) throw new Error("Not authenticated");

    const request = await ctx.db.get(args.requestId);
    if (!request) throw new Error("Request not found");
    if (request.senderId !== userId) throw new Error("Not authorized");

    await ctx.db.delete(args.requestId);
    return true;
  },
});

// Search users by name or email (excludes current user, existing friends, and pending requests)
export const searchUsers = query({
  args: { query: v.string() },
  handler: async (ctx, args) => {
    const userId = await getUserId(ctx);
    if (!userId) return [];

    const searchQuery = args.query.trim();
    if (searchQuery.length < 2) return [];

    // Run all 3 search indexes plus exclusion lookups in a single parallel batch
    const [
      firstNameResults,
      lastNameResults,
      emailResults,
      friendships,
      sentRequests,
      receivedRequests,
    ] = await Promise.all([
      ctx.db
        .query("users")
        .withSearchIndex("search_name", (q) =>
          q.search("firstName", searchQuery),
        )
        .take(50),
      ctx.db
        .query("users")
        .withSearchIndex("search_lastName", (q) =>
          q.search("lastName", searchQuery),
        )
        .take(50),
      ctx.db
        .query("users")
        .withSearchIndex("search_email", (q) => q.search("email", searchQuery))
        .take(50),
      ctx.db
        .query("friends")
        .withIndex("by_userId", (q) => q.eq("userId", userId))
        .collect(),
      ctx.db
        .query("friendRequests")
        .withIndex("by_senderId", (q) => q.eq("senderId", userId))
        .collect(),
      ctx.db
        .query("friendRequests")
        .withIndex("by_receiverId", (q) => q.eq("receiverId", userId))
        .collect(),
    ]);

    // Merge and deduplicate results
    const userMap = new Map<string, (typeof firstNameResults)[0]>();
    for (const user of [
      ...firstNameResults,
      ...lastNameResults,
      ...emailResults,
    ]) {
      userMap.set(user._id, user);
    }
    const candidateUsers = Array.from(userMap.values());

    const friendIds = new Set(friendships.map((f) => f.friendId));
    const pendingUserIds = new Set([
      ...sentRequests.map((r) => r.receiverId),
      ...receivedRequests.map((r) => r.senderId),
    ]);

    // Filter out self, guests, friends, and pending requests
    const results = candidateUsers
      .filter((user) => {
        // Exclude self
        if (user._id === userId) return false;
        // Exclude guest participants
        if (isGuestUser(user)) return false;
        // Exclude existing friends
        if (friendIds.has(user._id)) return false;
        // Exclude users with pending requests
        if (pendingUserIds.has(user._id)) return false;
        return true;
      })
      .slice(0, 20); // Limit final results

    return results.map((user) => ({
      id: user._id,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      avatarUrl: user.avatarUrl,
    }));
  },
});

// Remove a friend (unfriend)
export const removeFriend = mutation({
  args: { friendId: v.id("users") },
  handler: async (ctx, args) => {
    const userId = await getUserId(ctx);
    if (!userId) throw new Error("Not authenticated");

    // Find both friendship records and any pending requests in parallel
    const [friendship1, friendship2, friendRequest1, friendRequest2] =
      await Promise.all([
        ctx.db
          .query("friends")
          .withIndex("by_userId_friendId", (q) =>
            q.eq("userId", userId).eq("friendId", args.friendId),
          )
          .first(),
        ctx.db
          .query("friends")
          .withIndex("by_userId_friendId", (q) =>
            q.eq("userId", args.friendId).eq("friendId", userId),
          )
          .first(),
        ctx.db
          .query("friendRequests")
          .withIndex("by_senderId_receiverId", (q) =>
            q.eq("senderId", userId).eq("receiverId", args.friendId),
          )
          .first(),
        ctx.db
          .query("friendRequests")
          .withIndex("by_senderId_receiverId", (q) =>
            q.eq("senderId", args.friendId).eq("receiverId", userId),
          )
          .first(),
      ]);

    const deletes: Promise<void>[] = [];
    if (friendship1) deletes.push(ctx.db.delete(friendship1._id));
    if (friendship2) deletes.push(ctx.db.delete(friendship2._id));
    if (friendRequest1) deletes.push(ctx.db.delete(friendRequest1._id));
    if (friendRequest2) deletes.push(ctx.db.delete(friendRequest2._id));
    await Promise.all(deletes);

    return true;
  },
});

// Get count of pending friend requests
export const pendingRequestCount = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getUserId(ctx);
    if (!userId) return 0;

    const requests = await ctx.db
      .query("friendRequests")
      .withIndex("by_receiverId", (q) => q.eq("receiverId", userId))
      .collect();

    const senders = await Promise.all(
      requests.map((r) => ctx.db.get(r.senderId)),
    );

    return senders.filter((sender) => sender !== null && !isGuestUser(sender))
      .length;
  },
});
