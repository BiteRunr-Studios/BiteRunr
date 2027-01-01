import { expect, test } from "bun:test";
import { checkoutUrl, createToken, entry } from "../src/links";

test("group codes and private links have distinct entry points", () => {
  const open = (path) => entry(new URL(path, "https://example.test"));
  const token = createToken();
  expect(token).toMatch(/^[a-f0-9]{64}$/);
  expect(createToken()).not.toBe(token);
  expect(open("/join/ab23cd45")).toEqual({ kind: "join", code: "AB23CD45" });
  expect(open(`/bill#${token}`)).toEqual({ kind: "bill", token });
  expect(open("/bill#abcd1234").kind).toBe("invalid");
  expect(open(`/join/${token}`).kind).toBe("invalid");
  expect(open("/return?cancel=1")).toEqual({ kind: "return", cancel: true });
  expect(open("/profile").kind).toBe("invalid");
  expect(open("/history").kind).toBe("invalid");
});

test("reject insecure and lookalike checkout redirects", () => {
  expect(checkoutUrl("https://checkout.stripe.com/c/pay/test")).toBe(
    "https://checkout.stripe.com/c/pay/test",
  );
  for (const url of [
    "http://checkout.stripe.com",
    "https://checkout.stripe.com.invalid/",
    "https://checkout.stripe.com@other.invalid",
    "javascript:void(0)",
  ])
    expect(() => checkoutUrl(url)).toThrow();
});
