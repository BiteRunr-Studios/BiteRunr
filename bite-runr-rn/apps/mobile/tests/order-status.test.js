import { expect, test } from "bun:test";
import { orderStatus } from "../lib/order-status";

const base = {
  runner: true,
  runnerName: "Sam",
  open: true,
  priced: false,
  itemCount: 3,
  others: [],
};
const person = (name, ready = false) => ({ name, ready });

test("the runner sees who is still choosing", () => {
  const title = (...others) => orderStatus({ ...base, others }).title;
  expect(title(person("Ana"))).toBe("Waiting for Ana");
  expect(title(person("Ana"), person("Lee"))).toBe("Waiting for Ana and Lee");
  expect(title(person("Ana"), person("Lee"), person("Kai"))).toBe(
    "Waiting for 3 people",
  );
  expect(title(person("Ana", true), person("Lee"))).toBe("Waiting for Lee");
  expect(title(person("Ana", true))).toBe("Everyone’s ready");
});

test("an empty order never suggests starting pickup", () => {
  const empty = { ...base, itemCount: 0 };
  expect(orderStatus(empty).title).toBe("Nothing to pick up yet");
  expect(
    orderStatus({ ...empty, others: [person("Ana")] }).detail,
  ).not.toContain("start pickup early");
});

test("members see their own status, not the runner’s next step", () => {
  const member = { ...base, runner: false };
  expect(orderStatus(member).title).toBe("Your order is in");
  expect(orderStatus({ ...member, itemCount: 0 }).title).toBe(
    "You’re not ordering",
  );
  expect(orderStatus({ ...member, open: false })).toMatchObject({
    stage: "pickup",
    title: "Sam is picking up",
  });
  expect(orderStatus({ ...member, open: false, priced: true })).toMatchObject({
    stage: "split",
    title: "Your share is ready",
  });
});
