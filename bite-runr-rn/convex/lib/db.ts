import type { Doc, Id, TableNames } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";

type DbCtx = Pick<QueryCtx | MutationCtx, "db">;

/**
 * Per-handler document loader that deduplicates `ctx.db.get` calls by ID
 * within a single Convex query or mutation execution.
 */
export function createDocLoader<T extends TableNames>(ctx: DbCtx) {
  const cache = new Map<Id<T>, Promise<Doc<T> | null>>();

  return {
    get(id: Id<T>): Promise<Doc<T> | null> {
      const cached = cache.get(id);
      if (cached) {
        return cached;
      }

      const promise = ctx.db.get(id);
      cache.set(id, promise);
      return promise;
    },
  };
}
