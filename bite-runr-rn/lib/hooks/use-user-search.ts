import { useDebouncedValue } from "@/lib/perf";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";

export function useUserSearch(input: string) {
  const query = input.trim();
  const search = useDebouncedValue(query);
  // Never show results for an older search under a different name.
  return useQuery(
    api.friends.searchUsers,
    search.length >= 2 && search === query ? { query: search } : "skip",
  );
}
