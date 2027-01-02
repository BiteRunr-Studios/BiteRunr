import { formatCents } from "./money";

export const MAX_PEOPLE = 50;
export const MAX_BILL = 9999999n;

// The payer takes the first spare cent, then friends in selection order.
export function splitBill(total: bigint, people: number) {
  if (
    !Number.isInteger(people) ||
    people < 2 ||
    people > MAX_PEOPLE ||
    total < BigInt(people) ||
    total > MAX_BILL
  )
    return null;
  const base = total / BigInt(people);
  const extra = Number(total % BigInt(people));
  return Array.from({ length: people }, (_, i) => base + (i < extra ? 1n : 0n));
}

export function splitSummary(shares: bigint[]) {
  const high = shares[0];
  const low = shares[shares.length - 1];
  if (high === low) return `${formatCents(high)} each`;
  const extra = shares.filter((share) => share === high).length;
  return `${extra} × ${formatCents(high)}  +  ${shares.length - extra} × ${formatCents(low)}`;
}
