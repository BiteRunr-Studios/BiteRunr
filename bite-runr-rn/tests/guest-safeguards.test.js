import { createCtx } from "./guest-fixture";
import { expect, mock, test } from "bun:test";

let mockedAuthUser = null;

mock.module("../convex/auth", () => ({
  createAuth: () => ({}),
  authComponent: {
    registerRoutes: () => {},
    safeGetAuthUser: async () => mockedAuthUser,
  },
}));

mock.module("../convex/authHelper", () => ({
  getUserId: async (ctx) => ctx.userId,
  ensureUser: async (ctx) => ctx.userId,
  requireUserId: async (ctx) => {
    if (!ctx.userId) throw new Error("Not authenticated or user not found");
    return ctx.userId;
  },
  requireUserIdWithSync: async (ctx) => {
    if (!ctx.userId) throw new Error("Not authenticated");
    return ctx.userId;
  },
}));

// Load the unmocked authHelper implementation via a query specifier so it stays
// isolated from the module mock used by other Convex handler tests.
const realAuthHelper = await import("../convex/authHelper?real");
const users = await import("../convex/users");
const friends = await import("../convex/friends");
const squads = await import("../convex/squads");
const orders = await import("../convex/orders");

test("authHelper refuses to claim guest rows or blank emails", async () => {
  const ctx = createCtx({
    users: [
      {
        _id: "alex",
        _creationTime: 1,
        email: "alex@example.com",
        firstName: "Alex",
        lastName: "Runner",
      },
      {
        _id: "guest-1",
        _creationTime: 2,
        email: "",
        firstName: "Guest One",
        lastName: "",
        isGuest: true,
      },
      {
        _id: "guest-2",
        _creationTime: 3,
        email: "",
        firstName: "Guest Two",
        lastName: "",
        isGuest: true,
      },
      {
        _id: "guest-collision",
        _creationTime: 4,
        email: "newuser@example.com",
        firstName: "Collision",
        lastName: "",
        isGuest: true,
      },
    ],
  });

  // Blank or whitespace Better Auth email never claims or crashes on empty-email guests.
  for (const email of ["", "   ", null, undefined]) {
    mockedAuthUser = { email };
    expect(await realAuthHelper.getUserId(ctx)).toBeNull();
    expect(await realAuthHelper.ensureUser(ctx)).toBeNull();
    await expect(realAuthHelper.requireUserId(ctx)).rejects.toThrow();
    await expect(realAuthHelper.requireUserIdWithSync(ctx)).rejects.toThrow();
  }
  expect(ctx.writes).toHaveLength(0);

  // Even if a guest row somehow shares an email, auth ignores the guest and creates a real row.
  mockedAuthUser = { email: "newuser@example.com", name: "New User" };
  expect(await realAuthHelper.getUserId(ctx)).toBeNull();
  const createdId = await realAuthHelper.ensureUser(ctx);
  expect(createdId).not.toBeNull();
  expect(createdId).not.toBe("guest-collision");
  expect(ctx.docs.get(createdId)).toMatchObject({
    email: "newuser@example.com",
    firstName: "New",
    lastName: "User",
  });
  expect(ctx.docs.get(createdId).isGuest).toBeUndefined();

  // Normal existing account resolves cleanly.
  mockedAuthUser = { email: "alex@example.com" };
  expect(await realAuthHelper.getUserId(ctx)).toBe("alex");
  expect(await realAuthHelper.ensureUser(ctx)).toBe("alex");
});

test("users endpoints refuse to read or mutate guest rows", async () => {
  const ctx = createCtx(
    {
      users: [
        {
          _id: "guest-1",
          _creationTime: 1,
          email: "",
          firstName: "Maya",
          lastName: "",
          isGuest: true,
        },
      ],
    },
    "guest-1",
  );

  expect(await users.getCurrentUser._handler(ctx, {})).toBeNull();
  expect(await users.syncUser._handler(ctx, { firstName: "Real" })).toBeNull();
  await expect(
    users.updateProfile._handler(ctx, { firstName: "Changed" }),
  ).rejects.toThrow("Not authenticated");
  await expect(users.generateAvatarUploadUrl._handler(ctx, {})).rejects.toThrow(
    "Not authenticated",
  );
  await expect(
    users.updateAvatar._handler(ctx, { storageId: "file-1" }),
  ).rejects.toThrow("User not found");
  await expect(users.removeAvatar._handler(ctx, {})).rejects.toThrow(
    "User not found",
  );
  expect(ctx.writes).toHaveLength(0);
});

test("guests are non-discoverable and non-friendable across friends queries and mutations", async () => {
  const ctx = createCtx({
    users: [
      {
        _id: "alex",
        _creationTime: 1,
        email: "alex@example.com",
        firstName: "Alex",
        lastName: "Runner",
      },
      {
        _id: "maya-real",
        _creationTime: 2,
        email: "maya@example.com",
        firstName: "Maya",
        lastName: "Chen",
      },
      {
        _id: "maya-guest",
        _creationTime: 3,
        email: "",
        firstName: "Maya",
        lastName: "",
        isGuest: true,
      },
      {
        _id: "guest-no-flag",
        _creationTime: 4,
        email: "",
        firstName: "Maya",
        lastName: "",
      },
    ],
  });

  // Search excludes guest rows while keeping real accounts.
  const results = await friends.searchUsers._handler(ctx, { query: "Maya" });
  expect(results.map((u) => u.id)).toEqual(["maya-real"]);

  // Sending a friend request to a guest fails before any write or notification.
  await expect(
    friends.sendRequest._handler(ctx, { receiverId: "maya-guest" }),
  ).rejects.toThrow("User not found");
  await expect(
    friends.sendRequest._handler(ctx, { receiverId: "guest-no-flag" }),
  ).rejects.toThrow("User not found");
  expect(ctx.writes).toHaveLength(0);
  expect(ctx.scheduled).toHaveLength(0);

  // Even if stray friendship or request rows exist, queries hide guests and accept rejects.
  ctx.tables.friends.push(
    { _id: "f1", userId: "alex", friendId: "maya-real" },
    { _id: "f2", userId: "alex", friendId: "maya-guest" },
  );
  const strayReq = {
    _id: "req-guest",
    _creationTime: 10,
    senderId: "maya-guest",
    receiverId: "alex",
  };
  const realReq = {
    _id: "req-real",
    _creationTime: 11,
    senderId: "maya-real",
    receiverId: "alex",
  };
  const sentGuestReq = {
    _id: "req-sent-guest",
    _creationTime: 12,
    senderId: "alex",
    receiverId: "maya-guest",
  };
  ctx.tables.friendRequests.push(strayReq, realReq, sentGuestReq);
  ctx.docs.set(strayReq._id, strayReq);
  ctx.docs.set(realReq._id, realReq);
  ctx.docs.set(sentGuestReq._id, sentGuestReq);

  expect((await friends.list._handler(ctx, {})).map((f) => f.id)).toEqual([
    "maya-real",
  ]);
  expect(
    (await friends.listPendingRequests._handler(ctx, {})).map(
      (r) => r.sender.id,
    ),
  ).toEqual(["maya-real"]);
  expect(await friends.pendingRequestCount._handler(ctx, {})).toBe(1);
  expect(await friends.listSentRequests._handler(ctx, {})).toEqual([]);

  await expect(
    friends.acceptRequest._handler(ctx, { requestId: "req-guest" }),
  ).rejects.toThrow("Cannot accept friend request");
});

test("squads reject guests on write and filter them on read", async () => {
  const ctx = createCtx({
    users: [
      {
        _id: "alex",
        email: "alex@example.com",
        firstName: "Alex",
        lastName: "A",
      },
      {
        _id: "sam",
        email: "sam@example.com",
        firstName: "Sam",
        lastName: "S",
      },
      {
        _id: "guest-1",
        email: "",
        firstName: "Jo",
        lastName: "",
        isGuest: true,
      },
    ],
  });

  await expect(
    squads.create._handler(ctx, {
      name: "Lunch",
      color: "orange",
      icon: "Flame",
      memberIds: ["sam", "guest-1"],
    }),
  ).rejects.toThrow("Guest users cannot be added to a squad");
  expect(ctx.writes).toHaveLength(0);

  const squadId = await squads.create._handler(ctx, {
    name: "Lunch",
    color: "orange",
    icon: "Flame",
    memberIds: ["sam"],
  });

  await expect(
    squads.update._handler(ctx, {
      squadId,
      memberIds: ["sam", "guest-1"],
    }),
  ).rejects.toThrow("Guest users cannot be added to a squad");

  // Even if a stray guest ID existed in a squad document, list omits it from members and memberIds.
  ctx.docs.get(squadId).memberIds = ["sam", "guest-1"];
  const listed = await squads.list._handler(ctx, {});
  expect(listed).toHaveLength(1);
  expect(listed[0].memberIds).toEqual(["sam"]);
  expect(listed[0].members.map((m) => m.id)).toEqual(["sam"]);
});

test("guests stay in active orders and settlement, but stay out of reorders, suggested groups, and runner transfers", async () => {
  const ctx = createCtx({
    users: [
      {
        _id: "alex",
        email: "alex@example.com",
        firstName: "Alex",
        lastName: "Runner",
      },
      {
        _id: "sam",
        email: "sam@example.com",
        firstName: "Sam",
        lastName: "Friend",
      },
      {
        _id: "pat",
        email: "pat@example.com",
        firstName: "Pat",
        lastName: "Friend",
      },
      {
        _id: "guest-1",
        email: "",
        firstName: "Jo",
        lastName: "",
        isGuest: true,
      },
      {
        _id: "guest-2",
        email: "",
        firstName: "Casey",
        lastName: "",
        isGuest: true,
      },
    ],
    orders: [
      {
        _id: "run-1",
        _creationTime: 10,
        creatorId: "alex",
        name: "Tacos",
        status: "completed",
        paused: true,
      },
      {
        _id: "run-2",
        _creationTime: 20,
        creatorId: "alex",
        name: "Burgers",
        status: "active",
        paused: false,
      },
    ],
    orderLocations: [
      { _id: "loc-1", _creationTime: 10, orderId: "run-1", name: "Taqueria" },
      { _id: "loc-2", _creationTime: 20, orderId: "run-2", name: "Grill" },
    ],
    orderUsers: [
      // Run 1: Alex + Sam + Pat + Guest 1 (Guest 1 owes $8.50 unpaid)
      {
        _id: "ou-1-alex",
        _creationTime: 10,
        orderId: "run-1",
        userId: "alex",
        status: "done",
        settlementStatus: "confirmed",
        amountOwed: 1000n,
      },
      {
        _id: "ou-1-sam",
        _creationTime: 10,
        orderId: "run-1",
        userId: "sam",
        status: "done",
        settlementStatus: "confirmed",
        amountOwed: 900n,
      },
      {
        _id: "ou-1-pat",
        _creationTime: 10,
        orderId: "run-1",
        userId: "pat",
        status: "done",
        settlementStatus: "unpaid",
        amountOwed: 700n,
      },
      {
        _id: "ou-1-g1",
        _creationTime: 10,
        orderId: "run-1",
        userId: "guest-1",
        status: "done",
        settlementStatus: "unpaid",
        amountOwed: 850n,
      },
      // Run 2: Alex + Sam + Pat + Guest 2
      {
        _id: "ou-2-alex",
        _creationTime: 20,
        orderId: "run-2",
        userId: "alex",
        status: "done",
        settlementStatus: "unpaid",
        amountOwed: 0n,
      },
      {
        _id: "ou-2-sam",
        _creationTime: 20,
        orderId: "run-2",
        userId: "sam",
        status: "done",
        settlementStatus: "unpaid",
        amountOwed: 0n,
      },
      {
        _id: "ou-2-pat",
        _creationTime: 20,
        orderId: "run-2",
        userId: "pat",
        status: "done",
        settlementStatus: "unpaid",
        amountOwed: 0n,
      },
      {
        _id: "ou-2-g2",
        _creationTime: 20,
        orderId: "run-2",
        userId: "guest-2",
        status: "done",
        settlementStatus: "unpaid",
        amountOwed: 0n,
      },
    ],
    orderItems: [
      {
        _id: "item-1",
        orderLocationId: "loc-2",
        orderUserId: "ou-2-g2",
        text: "Cheeseburger",
        sortOrder: 0,
      },
    ],
  });

  // Active order keeps guest visible and flags isGuest.
  const activeDetail = await orders.get._handler(ctx, { orderId: "run-2" });
  expect(activeDetail.count).toBe(1);
  expect(activeDetail.completionStats.total).toBe(4);
  const guestMember = activeDetail.orderUsers.find(
    (m) => m.userId === "guest-2",
  );
  expect(guestMember).toMatchObject({
    userId: "guest-2",
    isGuest: true,
    itemCount: 1,
    hasStripePaymentsEnabled: false,
  });

  // Completed order & settlement preserve guests and their balances.
  const completed = await orders.getCompletedOrderDetails._handler(ctx, {
    orderId: "run-1",
  });
  expect(completed.stats.participantCount).toBe(4);
  expect(
    completed.participants.find((p) => p.userId === "guest-1"),
  ).toMatchObject({
    firstName: "Jo",
    isGuest: true,
    amountOwed: 850,
    settlementStatus: "unpaid",
  });

  expect(await orders.getSettlementSummary._handler(ctx, {})).toEqual({
    owedToMe: 1550,
    iOwe: 0,
  });
  const debts = await orders.getOutstandingDebts._handler(ctx, {});
  expect(debts.map((d) => [d.userId, d.amountOwed])).toEqual([
    ["guest-1", 850],
    ["pat", 700],
  ]);

  // Suggested frequent groups ignore guests and still group real co-orderers.
  const frequent = await orders.getFrequentGroups._handler(ctx, {});
  expect(frequent.squads).toHaveLength(1);
  expect(frequent.squads[0].members.map((m) => m.id).sort()).toEqual([
    "pat",
    "sam",
  ]);
  expect(frequent.squads[0].memberIds).toBe("pat,sam");

  // Transferring runner to a guest is rejected before modifying the order.
  await expect(
    orders.transferRunner._handler(ctx, {
      orderId: "run-2",
      newCreatorId: "guest-2",
    }),
  ).rejects.toThrow("Guest participants cannot become the runner");
  expect(ctx.docs.get("run-2").creatorId).toBe("alex");

  // Starting the run skips guests when scheduling push notifications.
  ctx.scheduled.length = 0;
  await orders.update._handler(ctx, { orderId: "run-2", paused: true });
  expect(ctx.scheduled).toHaveLength(1);
  expect(ctx.scheduled[0].payload.userIds.sort()).toEqual(["pat", "sam"]);

  // Creating a new order (e.g. reorder) strips guest IDs from friendIds.
  ctx.scheduled.length = 0;
  const reorderedId = await orders.create._handler(ctx, {
    name: "Tacos again",
    locationNames: ["Taqueria"],
    friendIds: ["sam", "guest-1"],
  });
  const reorderedMembers = ctx.tables.orderUsers
    .filter((ou) => ou.orderId === reorderedId)
    .map((ou) => ou.userId)
    .sort();
  expect(reorderedMembers).toEqual(["alex", "sam"]);
  expect(ctx.scheduled).toHaveLength(1);
  expect(ctx.scheduled[0].payload.userIds).toEqual(["sam"]);

  // Equal split rejects an existing guest ID in friendIds even if a stray friends row existed.
  ctx.tables.friends.push({
    _id: "stray-f",
    userId: "alex",
    friendId: "guest-1",
  });
  await expect(
    orders.splitBillWithFriends._handler(ctx, {
      total: 1000n,
      name: "Split",
      friendIds: ["guest-1"],
    }),
  ).rejects.toThrow("Select current friends to split this bill");
});

test("frequent groups do not form from 1 friend + guests", async () => {
  const ctx = createCtx({
    users: [
      { _id: "alex", email: "a@x.test", firstName: "Alex", lastName: "" },
      { _id: "sam", email: "s@x.test", firstName: "Sam", lastName: "" },
      {
        _id: "g1",
        email: "",
        firstName: "G1",
        lastName: "",
        isGuest: true,
      },
    ],
    orders: [
      {
        _id: "r1",
        _creationTime: 1,
        creatorId: "alex",
        name: "R1",
        status: "completed",
        paused: true,
      },
      {
        _id: "r2",
        _creationTime: 2,
        creatorId: "alex",
        name: "R2",
        status: "completed",
        paused: true,
      },
    ],
    orderUsers: [
      { _id: "ou1", orderId: "r1", userId: "alex" },
      { _id: "ou2", orderId: "r1", userId: "sam" },
      { _id: "ou3", orderId: "r1", userId: "g1" },
      { _id: "ou4", orderId: "r2", userId: "alex" },
      { _id: "ou5", orderId: "r2", userId: "sam" },
      { _id: "ou6", orderId: "r2", userId: "g1" },
    ],
  });

  expect(await orders.getFrequentGroups._handler(ctx, {})).toEqual({
    squads: [],
  });
});
