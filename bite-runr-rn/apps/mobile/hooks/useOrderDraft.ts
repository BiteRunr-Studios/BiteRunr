import { useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Id } from "@/convex/_generated/dataModel";

// `base` is the saved order the edit started from, so an old draft can’t
// replace items saved later from another device.
type Draft = Record<Id<"orderLocations">, { base: string; text: string }>;

/**
 * Unsent items by stop. An order member is one person in one order, so their
 * id keeps drafts apart. Remount (with a key) when the member changes.
 */
export function useOrderDraft(orderUserId: Id<"orderUsers">) {
  const key = `order-draft:${orderUserId}`;
  const [draft, setDraft] = useState<Draft | null>(null);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(key)
      .then((raw): Draft => (raw ? JSON.parse(raw) : {}))
      .catch((error): Draft => {
        console.error("Failed to read order draft:", error);
        return {};
      })
      .then((saved) => {
        if (active) setDraft(saved);
      });
    return () => {
      active = false;
    };
  }, [key]);

  function edit(stop: Id<"orderLocations">, base: string, text: string) {
    if (!draft) return;
    const next = { ...draft, [stop]: { base, text } };
    setDraft(next);
    AsyncStorage.setItem(key, JSON.stringify(next)).catch((error) =>
      console.error("Failed to save order draft:", error),
    );
  }

  function clear() {
    setDraft({});
    AsyncStorage.removeItem(key).catch((error) =>
      console.error("Failed to clear order draft:", error),
    );
  }

  return { draft, edit, clear };
}
