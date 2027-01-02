export {
  buildInviteUrl,
  getGuestWebUrl,
  inviteCodeFrom,
  normalizeGuestWebUrl,
} from "./invite-links";

export function runDetails(name: string, stops: string[]) {
  const locationNames = stops.map((stop) => stop.trim()).filter(Boolean);
  if (!locationNames.length) return null;
  return { name: name.trim() || locationNames[0], locationNames };
}

export function reorderParams(
  run: {
    name: string;
    orderLocations: { name: string }[];
    orderUsers: {
      userId: string;
      isGuest?: boolean;
      user?: { isGuest?: boolean } | null;
    }[];
  },
  userId: string,
) {
  return {
    reorderName: run.name,
    reorderLocationNames: JSON.stringify(run.orderLocations.map((s) => s.name)),
    reorderFriendIds: run.orderUsers
      .filter((member) => !member.isGuest && !member.user?.isGuest)
      .map((member) => member.userId)
      .filter((id) => id !== userId)
      .join(","),
  };
}

export function needsPayment(
  run: {
    order: { creatorId: string; status: string };
    orderUsers: {
      userId: string;
      amountOwed: bigint;
      settlementStatus: string;
    }[];
  },
  userId: string,
) {
  if (run.order.status === "cancelled" || run.order.creatorId === userId)
    return false;
  return run.orderUsers.some(
    (member) =>
      member.userId === userId &&
      member.amountOwed > 0n &&
      (member.settlementStatus === "unpaid" ||
        member.settlementStatus === "claimed"),
  );
}
