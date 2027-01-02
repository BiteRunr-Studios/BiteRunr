import { useState } from "react";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";

export function useCreateOrder() {
  const createOrder = useMutation(api.orders.create);
  const [isPending, setIsPending] = useState(false);

  return {
    mutateAsync: async (orderData: {
      name: string;
      comments: string | null;
      locationNames: string[];
      friendIds: string[];
    }) => {
      setIsPending(true);
      try {
        return await createOrder({
          name: orderData.name,
          comments: orderData.comments ?? undefined,
          locationNames: orderData.locationNames,
          friendIds: orderData.friendIds as Id<"users">[],
        });
      } finally {
        setIsPending(false);
      }
    },
    isPending,
  };
}
