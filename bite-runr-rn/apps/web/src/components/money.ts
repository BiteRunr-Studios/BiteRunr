const cad = new Intl.NumberFormat("en-CA", {
  style: "currency",
  currency: "CAD",
});

export const money = (cents: number) => cad.format(cents / 100);

export const itemCount = (count: number) =>
  `${count} ${count === 1 ? "item" : "items"}`;
