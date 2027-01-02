/** Format integer cents without a floating-point conversion. */
export function formatCents(cents: number | bigint) {
  const digits = cents.toString().replace("-", "").padStart(3, "0");
  return `${cents < 0 ? "-" : ""}$${digits.slice(0, -2)}.${digits.slice(-2)}`;
}

/** Editable amount for a field that draws its own dollar sign. */
export function priceText(cents: number | bigint) {
  return formatCents(cents).replace("$", "");
}

/** Keep incomplete decimal input editable and convert whole digits to cents. */
export function priceInput(text: string) {
  const value = text.trim().replace(/^\$/, "").replace(",", ".");
  if (!/^\d*(?:\.\d{0,2})?$/.test(value)) return null;
  const [whole, fraction = ""] = value.split(".");
  const cents =
    value === "" || value === "."
      ? null
      : Number(whole + fraction.padEnd(2, "0"));
  if (cents !== null && !Number.isSafeInteger(cents)) return null;
  return { value, cents };
}
