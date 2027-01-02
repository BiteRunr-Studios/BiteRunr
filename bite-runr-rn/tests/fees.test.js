import { expect, test } from "bun:test";
import { calculatePlatformFee } from "../convex/fees";

test("card fees add 90 cents to 4% of each positive share, then apply a $1 floor", () => {
  for (const [share, fee] of [
    [-1, 0],
    [0, 0],
    [1, 100],
    [250, 100],
    [262, 100],
    [263, 101],
    [500, 110],
    [1250, 140],
    [2400, 186],
    [10000, 490],
  ]) {
    expect(calculatePlatformFee(share)).toBe(fee);
  }
});
