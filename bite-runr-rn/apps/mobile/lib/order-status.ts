type Person = { name: string; ready: boolean };

export type OrderStage = "order" | "pickup" | "split";

export type OrderStatus = { stage: OrderStage; title: string; detail: string };

function listNames(names: string[]) {
  return names.length <= 2 ? names.join(" and ") : `${names.length} people`;
}

/** Says where a group order is and what this person should do next. */
export function orderStatus({
  runner,
  runnerName,
  open,
  priced,
  itemCount,
  others,
}: {
  runner: boolean;
  runnerName: string;
  open: boolean;
  priced: boolean;
  itemCount: number;
  others: Person[];
}): OrderStatus {
  if (!open) {
    const stage = priced ? "split" : "pickup";
    if (runner)
      return priced
        ? {
            stage,
            title: "Prices are in",
            detail: "Check the prices, then see who owes what.",
          }
        : {
            stage,
            title: "Time to pick up",
            detail: "Open the pickup list, then scan the receipt to split it.",
          };
    return priced
      ? {
          stage,
          title: "Your share is ready",
          detail: `See what you owe ${runnerName}.`,
        }
      : {
          stage,
          title: `${runnerName} is picking up`,
          detail: "Your share shows up here once the prices are in.",
        };
  }

  const stage = "order";
  const waiting = others.filter((person) => !person.ready);
  if (!runner)
    return {
      stage,
      title: itemCount ? "Your order is in" : "You’re not ordering",
      detail: `You can make changes until ${runnerName} starts pickup.`,
    };
  if (waiting.length)
    return {
      stage,
      title: `Waiting for ${listNames(waiting.map((person) => person.name))}`,
      detail: itemCount
        ? "They’re still choosing. You can wait or start pickup early."
        : "They’re still choosing. You can start once there’s an item.",
    };
  if (!itemCount)
    return {
      stage,
      title: "Nothing to pick up yet",
      detail: "Add your items, or invite people to add theirs.",
    };
  return others.length
    ? {
        stage,
        title: "Everyone’s ready",
        detail: "Starting pickup locks the order so nobody can change it.",
      }
    : {
        stage,
        title: "Your order is in",
        detail: "Invite people to join, or start pickup when you’re ready.",
      };
}
