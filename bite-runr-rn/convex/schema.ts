import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

// Enum validators
export const orderStatusValidator = v.union(
  v.literal("created"),
  v.literal("active"),
  v.literal("completed"),
  v.literal("cancelled"),
);

export const orderUserStatusValidator = v.union(
  v.literal("ordering"),
  v.literal("done"),
);

export const settlementStatusValidator = v.union(
  v.literal("unpaid"),
  v.literal("claimed"),
  v.literal("confirmed"),
  v.literal("settled_in_person"),
);

export const stripePaymentStatusValidator = v.union(
  v.literal("pending"),
  v.literal("completed"),
  v.literal("failed"),
  v.literal("expired"),
);

// Why a guest card payment needs a person to settle or refund it.
export const guestCheckoutReviewValidator = v.union(
  v.literal("participant_removed"),
  v.literal("order_missing"),
  v.literal("settlement_changed"),
  v.literal("amount_changed"),
  v.literal("runner_unknown"),
  v.literal("session_mismatch"),
);

const pausedAiSummaryValidator = v.object({
  signature: v.string(),
  generatedAt: v.number(),
  locations: v.array(
    v.object({
      orderLocationId: v.id("orderLocations"),
      groups: v.array(
        v.object({
          displayName: v.string(),
          orderItemIds: v.array(v.id("orderItems")),
        }),
      ),
    }),
  ),
});

export default defineSchema({
  // Users table - managed by Better Auth component but we define the schema for our code
  // Better Auth adds the core fields, we add our custom fields
  users: defineTable({
    email: v.string(),
    firstName: v.string(),
    lastName: v.string(),
    avatarUrl: v.optional(v.string()),
    avatarStorageId: v.optional(v.id("_storage")),
    stripeCustomerId: v.optional(v.string()),
    isGuest: v.optional(v.boolean()),
    hasCreatedOrder: v.optional(v.boolean()),
  })
    .index("email", ["email"])
    .searchIndex("search_name", { searchField: "firstName" })
    .searchIndex("search_lastName", { searchField: "lastName" })
    .searchIndex("search_email", { searchField: "email" }),

  // Browser capabilities are deliberately separate from public user/member data.
  guestAccess: defineTable({
    orderUserId: v.id("orderUsers"),
    digest: v.string(),
    invite: v.optional(v.string()), // absent on a read-only bill link
    expiresAt: v.number(),
  })
    .index("by_digest", ["digest"])
    .index("by_member", ["orderUserId"]),

  // A single reservation prevents a second checkout or cash settlement in flight.
  // Rows with `review` are kept for manual reconciliation and never retried.
  guestCheckouts: defineTable({
    orderUserId: v.id("orderUsers"),
    runnerId: v.optional(v.id("users")), // absent on older reservations
    destination: v.string(),
    amount: v.number(),
    fee: v.number(),
    sessionId: v.optional(v.string()),
    expiresAt: v.number(),
    review: v.optional(guestCheckoutReviewValidator),
  }).index("by_member", ["orderUserId"]),

  // Friends relationship
  friends: defineTable({
    userId: v.id("users"),
    friendId: v.id("users"),
  })
    .index("by_userId", ["userId"])
    .index("by_userId_friendId", ["userId", "friendId"]),

  // Friend requests (pending only - rows are deleted on accept/decline)
  friendRequests: defineTable({
    senderId: v.id("users"),
    receiverId: v.id("users"),
  })
    .index("by_senderId", ["senderId"])
    .index("by_receiverId", ["receiverId"])
    .index("by_senderId_receiverId", ["senderId", "receiverId"]),

  // Orders
  orders: defineTable({
    name: v.string(),
    creatorId: v.id("users"),
    comments: v.optional(v.string()),
    status: orderStatusValidator,
    paused: v.boolean(),
    equalSplit: v.optional(v.boolean()), // a saved bill split, not a food run
    pausedAiSummary: v.optional(pausedAiSummaryValidator),
  }).index("by_creatorId", ["creatorId"]),

  // Order users (participants in an order)
  orderUsers: defineTable({
    userId: v.id("users"),
    orderId: v.id("orders"),
    status: orderUserStatusValidator,
    settlementStatus: settlementStatusValidator,
    amountOwed: v.int64(),
  })
    .index("by_userId", ["userId"])
    .index("by_orderId", ["orderId"])
    .index("by_userId_orderId", ["userId", "orderId"]),

  // Order locations (which locations are part of an order)
  orderLocations: defineTable({
    orderId: v.id("orders"),
    name: v.string(),
    receiptTotalInCents: v.optional(v.int64()), // Receipt total including tax (set from receipt scanning)
  }).index("by_orderId", ["orderId"]),

  // Order items (individual items ordered by users)
  orderItems: defineTable({
    orderLocationId: v.id("orderLocations"),
    orderUserId: v.id("orderUsers"),
    text: v.string(),
    sortOrder: v.number(),
    priceInCents: v.optional(v.int64()), // Line total in cents (set from receipt scanning/manual entry)
  })
    .index("by_orderLocationId", ["orderLocationId"])
    .index("by_orderUserId", ["orderUserId"])
    .index("by_orderUserId_orderLocationId", ["orderUserId", "orderLocationId"])
    .index("by_orderLocationId_sortOrder", ["orderLocationId", "sortOrder"]),

  // Stripe Connect accounts (runners who receive card payments)
  connectedAccounts: defineTable({
    userId: v.id("users"),
    stripeAccountId: v.string(),
    onboardingComplete: v.boolean(),
    payoutsEnabled: v.boolean(),
    chargesEnabled: v.boolean(),
    email: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_userId", ["userId"])
    .index("by_stripeAccountId", ["stripeAccountId"]),

  // Stripe payments (member → runner via Stripe Connect)
  stripePayments: defineTable({
    buyerId: v.id("users"),
    sellerId: v.id("users"),
    orderId: v.id("orders"),
    orderUserId: v.id("orderUsers"),
    stripeSessionId: v.optional(v.string()),
    stripePaymentIntentId: v.optional(v.string()),
    amount: v.number(),
    platformFee: v.number(),
    currency: v.string(),
    description: v.string(),
    status: stripePaymentStatusValidator,
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_stripeSessionId", ["stripeSessionId"])
    .index("by_orderUserId", ["orderUserId"])
    .index("by_stripePaymentIntentId", ["stripePaymentIntentId"]),

  // Device push token ownership (tracks which user owns which device token)
  devicePushTokens: defineTable({
    pushToken: v.string(),
    userId: v.id("users"),
  })
    .index("by_pushToken", ["pushToken"])
    .index("by_userId", ["userId"]),

  // Order invites (QR code-based group joining)
  orderInvites: defineTable({
    orderId: v.id("orders"),
    code: v.string(), // 8-char alphanumeric code
    createdBy: v.id("users"),
    expiresAt: v.number(), // Timestamp when invite expires
    usageCount: v.number(), // Number of times this invite has been used
    maxUses: v.optional(v.number()), // Optional limit on uses (null = unlimited)
    isActive: v.boolean(), // Can be deactivated by creator
  })
    .index("by_code", ["code"])
    .index("by_orderId", ["orderId"])
    .index("by_orderId_isActive", ["orderId", "isActive"]),

  // Named squads (user-created groups of friends)
  squads: defineTable({
    name: v.string(),
    creatorId: v.id("users"),
    color: v.string(), // "orange" | "lilac" | "mint" | "coral" | "yolk"
    icon: v.string(), // lucide icon name
    memberIds: v.array(v.id("users")),
  }).index("by_creatorId", ["creatorId"]),

  // Waitlist signups
  waitlist: defineTable({
    email: v.string(),
    signedUpAt: v.number(),
  }).index("by_email", ["email"]),
});
