import { expect, test } from "bun:test";
import { deliLayout } from "../lib/deli-layout";

const sideBar = { top: 0, right: 84, bottom: 34, left: 0 };
const inner = { width: 951, height: 669 };

test("the cover uses one column and excludes the vertical status area", () => {
  const layout = deliLayout({ width: 466, height: 678 }, sideBar, 1);
  expect(layout.wide).toBe(false);
  expect(layout.width).toBe(382);
  expect(layout.height).toBe(644);
});

test("the inner screen keeps the gutter centered with the status area on either side", () => {
  for (const insets of [sideBar, { ...sideBar, left: 84, right: 0 }]) {
    const { wide, left, right, gap, width } = deliLayout(inner, insets, 1);
    expect(wide).toBe(true);
    expect(insets.left + left + gap / 2).toBe(inner.width / 2);
    expect(left + right + gap).toBe(width);
  }
});

test("a narrower window or large text collapses the columns", () => {
  expect(deliLayout({ width: 800, height: 669 }, sideBar, 1).wide).toBe(false);
  expect(deliLayout(inner, sideBar, 1.6).wide).toBe(false);
});
