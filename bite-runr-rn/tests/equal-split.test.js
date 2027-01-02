import { expect, test } from "bun:test";
import {
  MAX_BILL,
  MAX_PEOPLE,
  splitBill,
  splitSummary,
} from "../packages/shared/equal-split";

test("uneven bills assign spare cents individually, starting with the payer", () => {
  expect(splitBill(1000n, 3)).toEqual([334n, 333n, 333n]);
  expect(splitSummary(splitBill(1001n, 3))).toBe("2 × $3.34  +  1 × $3.33");
  expect(splitSummary(splitBill(2200n, 2))).toBe("$11.00 each");
  for (let people = 2; people <= MAX_PEOPLE; people++) {
    const shares = splitBill(MAX_BILL, people);
    expect(shares.reduce((sum, v) => sum + v, 0n)).toBe(MAX_BILL);
    expect(shares[0] - shares.at(-1) <= 1n).toBe(true);
  }
});
test("the preview and saved bill share the same limits", () => {
  for (const size of [1, 1.5, 0, -1, 51, NaN])
    expect(splitBill(500n, size)).toBeNull();
  expect(splitBill(2n, 3)).toBeNull();
  expect(splitBill(MAX_BILL + 1n, 3)).toBeNull();
});
