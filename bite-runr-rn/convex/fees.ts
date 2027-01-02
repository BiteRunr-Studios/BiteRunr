// Card fees are per payer, in CAD cents. Apply the minimum after adding the fixed fee.
const PERCENT = 4;
const FIXED_CENTS = 90;
const MINIMUM_CENTS = 100;

export function calculatePlatformFee(amountCents: number): number {
  if (amountCents <= 0) return 0;
  const variableCents = Math.round((amountCents * PERCENT) / 100);
  return Math.max(MINIMUM_CENTS, FIXED_CENTS + variableCents);
}
