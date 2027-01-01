import { v } from "convex/values";
import { query, mutation } from "./_generated/server";
import { getUserId } from "./authHelper";
import { createDocLoader } from "./lib/db";
import type { Id } from "./_generated/dataModel";

import { isGuestUser } from "./lib/guestAccess";

// List all squads the current user is a member of or created
export const list = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getUserId(ctx);
    if (!userId) return [];

    // NOTE: Finding squads where user is a member requires a scan until a
    // `squadMembers` join table is added in schema.ts. Partitioning one scan
    // avoids a redundant `by_creatorId` query while preserving `[...created, ...memberOf]` order.
    const allSquads = await ctx.db.query("squads").collect();
    const created: typeof allSquads = [];
    const memberOf: typeof allSquads = [];
    for (const squad of allSquads) {
      if (squad.creatorId === userId) {
        created.push(squad);
      } else if (squad.memberIds.includes(userId)) {
        memberOf.push(squad);
      }
    }

    const squads = [...created, ...memberOf];
    if (squads.length === 0) return [];

    const userLoader = createDocLoader<"users">(ctx);

    // Resolve member and creator details with deduplicated user reads
    return Promise.all(
      squads.map(async (squad) => {
        const [rawMembers, creator] = await Promise.all([
          Promise.all(
            squad.memberIds.map(async (memberId) => {
              const user = await userLoader.get(memberId as Id<"users">);
              return user && !isGuestUser(user)
                ? {
                    id: user._id,
                    firstName: user.firstName,
                    lastName: user.lastName,
                    avatarUrl: user.avatarUrl,
                  }
                : null;
            }),
          ),
          userLoader.get(squad.creatorId),
        ]);

        const members = rawMembers.filter((m) => m !== null);
        return {
          id: squad._id,
          name: squad.name,
          color: squad.color,
          icon: squad.icon,
          memberIds: members.map((m) => m.id),
          members,
          isCreator: squad.creatorId === userId,
          creatorName: creator
            ? `${creator.firstName} ${creator.lastName}`
            : "",
        };
      }),
    );
  },
});

// Create a new squad
export const create = mutation({
  args: {
    name: v.string(),
    color: v.string(),
    icon: v.string(),
    memberIds: v.array(v.id("users")),
  },
  handler: async (ctx, args) => {
    const userId = await getUserId(ctx);
    if (!userId) throw new Error("Not authenticated");

    const name = args.name.trim();
    if (!name) throw new Error("Squad name is required");

    // Deduplicate memberIds and ensure creator is not in the list
    const memberIds = [
      ...new Set(args.memberIds.filter((id) => id !== userId)),
    ];

    const memberDocs = await Promise.all(memberIds.map((id) => ctx.db.get(id)));
    for (const member of memberDocs) {
      if (!member) throw new Error("User not found");
      if (isGuestUser(member)) {
        throw new Error("Guest users cannot be added to a squad");
      }
    }

    return ctx.db.insert("squads", {
      name,
      creatorId: userId,
      color: args.color,
      icon: args.icon,
      memberIds,
    });
  },
});

// Update an existing squad
export const update = mutation({
  args: {
    squadId: v.id("squads"),
    name: v.optional(v.string()),
    color: v.optional(v.string()),
    icon: v.optional(v.string()),
    memberIds: v.optional(v.array(v.id("users"))),
  },
  handler: async (ctx, args) => {
    const userId = await getUserId(ctx);
    if (!userId) throw new Error("Not authenticated");

    const squad = await ctx.db.get(args.squadId);
    if (!squad) throw new Error("Squad not found");
    if (squad.creatorId !== userId) throw new Error("Not authorized");

    const patch: Partial<{
      name: string;
      color: string;
      icon: string;
      memberIds: Id<"users">[];
    }> = {};
    if (args.name !== undefined) {
      const name = args.name.trim();
      if (!name) throw new Error("Squad name is required");
      patch.name = name;
    }
    if (args.color !== undefined) patch.color = args.color;
    if (args.icon !== undefined) patch.icon = args.icon;
    if (args.memberIds !== undefined) {
      const nextMemberIds = [
        ...new Set(args.memberIds.filter((id) => id !== userId)),
      ];
      const memberDocs = await Promise.all(
        nextMemberIds.map((id) => ctx.db.get(id)),
      );
      for (const member of memberDocs) {
        if (!member) throw new Error("User not found");
        if (isGuestUser(member)) {
          throw new Error("Guest users cannot be added to a squad");
        }
      }
      patch.memberIds = nextMemberIds;
    }

    await ctx.db.patch(args.squadId, patch);
    return true;
  },
});

// Delete a squad (creator only)
export const remove = mutation({
  args: { squadId: v.id("squads") },
  handler: async (ctx, args) => {
    const userId = await getUserId(ctx);
    if (!userId) throw new Error("Not authenticated");

    const squad = await ctx.db.get(args.squadId);
    if (!squad) throw new Error("Squad not found");
    if (squad.creatorId !== userId) throw new Error("Not authorized");

    await ctx.db.delete(args.squadId);
    return true;
  },
});
