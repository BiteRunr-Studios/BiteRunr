import { expect, test } from "bun:test";
import {
  buildInviteUrl,
  getGuestWebUrl,
  inviteCodeFrom,
  needsPayment,
  normalizeGuestWebUrl,
  reorderParams,
  runDetails,
} from "../lib/run-flow";
import { formatCents, priceInput, priceText } from "@biterunr/shared/money";
import {
  autoMatchReceiptItems,
  calculateSimilarity,
} from "@biterunr/shared/fuzzy-match";

test("manual entry and QR accept the same code and only BiteRunr links", () => {
  expect(inviteCodeFrom("  abcd2345 ", null)).toBe("ABCD2345");
  expect(inviteCodeFrom("biterunr://join/aBCd2345", null)).toBe("ABCD2345");
  for (const invalid of [
    "",
    "a",
    "abcd23456",
    "ab@d2345",
    "https://other.example/join/ABCD2345",
    "biterunr://join/ABCD2345/extra",
  ]) {
    expect(inviteCodeFrom(invalid, null)).toBeNull();
  }
});

test("guest web URL handoff formats and parses configured hosts while keeping native fallback", () => {
  // Unconfigured or invalid URLs fall back to native app deep links.
  for (const unconfigured of [
    null,
    "",
    "   ",
    "false",
    "not a url",
    "ftp://guest.example.com",
    "javascript:alert(1)",
    "biterunr://join",
    "https://user:pass@guest.example.com",
    "https://guest.example.com/a/../b",
    "https://guest.example.com/order/",
  ]) {
    expect(normalizeGuestWebUrl(unconfigured)).toBeNull();
    expect(buildInviteUrl("abcd2345", unconfigured)).toBe(
      "biterunr://join/ABCD2345",
    );
  }

  // Configured host normalization & QR/share URL formatting.
  expect(buildInviteUrl("abcd2345", "https://guest.example.com")).toBe(
    "https://guest.example.com/join/ABCD2345",
  );
  expect(buildInviteUrl("abcd2345", "https://guest.example.com/")).toBe(
    "https://guest.example.com/join/ABCD2345",
  );
  expect(buildInviteUrl("abcd2345", "guest.example.com")).toBe(
    "https://guest.example.com/join/ABCD2345",
  );
  expect(buildInviteUrl("abcd2345", "http://guest.example.com")).toBe(
    "https://guest.example.com/join/ABCD2345",
  );
  expect(buildInviteUrl("abcd2345", "https://guest.example.com/join/")).toBe(
    "https://guest.example.com/join/ABCD2345",
  );
  expect(buildInviteUrl("abcd2345", "http://localhost:5173/")).toBe(
    "http://localhost:5173/join/ABCD2345",
  );

  // In-app scanner & manual paste accept the configured guest web URL and native links.
  const host = "https://guest.example.com/";
  expect(inviteCodeFrom(buildInviteUrl("ab2cdefg", host), host)).toBe(
    "AB2CDEFG",
  );
  expect(
    inviteCodeFrom("HTTPS://GUEST.EXAMPLE.COM/JOIN/ab2cdefg/?src=qr#top", host),
  ).toBe("AB2CDEFG");
  expect(inviteCodeFrom("biterunr://join/ab2cdefg", host)).toBe("AB2CDEFG");
  expect(inviteCodeFrom("ab2cdefg", host)).toBe("AB2CDEFG");

  // Unrelated hosts, protocol downgrades, credentials, and extra path segments stay rejected.
  for (const rejected of [
    "https://other.example/join/AB2CDEFG",
    "https://guest.example.com.evil.com/join/AB2CDEFG",
    "http://guest.example.com/join/AB2CDEFG",
    "https://guest.example.com/join/AB2CDEFG/extra",
    "https://guest.example.com/other/AB2CDEFG",
    "https://user@guest.example.com/join/AB2CDEFG",
    "https://guest.example.com:8443/join/AB2CDEFG",
  ]) {
    expect(inviteCodeFrom(rejected, host)).toBeNull();
  }

  // Env var integration when no explicit override is passed.
  const previous = process.env.EXPO_PUBLIC_GUEST_WEB_URL;
  try {
    process.env.EXPO_PUBLIC_GUEST_WEB_URL = "https://orders.example.test/";
    expect(getGuestWebUrl()).toBe("https://orders.example.test");
    expect(buildInviteUrl("wxyz2345")).toBe(
      "https://orders.example.test/join/WXYZ2345",
    );
    expect(inviteCodeFrom("https://orders.example.test/join/wxyz2345")).toBe(
      "WXYZ2345",
    );
    delete process.env.EXPO_PUBLIC_GUEST_WEB_URL;
    expect(getGuestWebUrl()).toBeNull();
    expect(buildInviteUrl("wxyz2345")).toBe("biterunr://join/WXYZ2345");
    expect(
      inviteCodeFrom("https://orders.example.test/join/wxyz2345"),
    ).toBeNull();
  } finally {
    if (previous === undefined) delete process.env.EXPO_PUBLIC_GUEST_WEB_URL;
    else process.env.EXPO_PUBLIC_GUEST_WEB_URL = previous;
  }
});

test("a pickup spot alone is enough and custom names win", () => {
  expect(runDetails("Lunch", ["", " "])).toBeNull();
  expect(runDetails(" ", ["", " Tacos ", "Tea"])).toEqual({
    name: "Tacos",
    locationNames: ["Tacos", "Tea"],
  });
  expect(runDetails(" Lunch ", ["Tacos"])).toEqual({
    name: "Lunch",
    locationNames: ["Tacos"],
  });
});

test("Again preserves commas in names, leaves the runner out, and excludes guests", () => {
  const params = reorderParams(
    {
      name: "Pizza & pasta",
      orderLocations: [{ name: "123 Front St, Toronto" }, { name: "Café" }],
      orderUsers: [
        { userId: "a", isGuest: false },
        { userId: "b", isGuest: false },
        { userId: "guest-1", isGuest: true },
        { userId: "guest-2", user: { isGuest: true } },
      ],
    },
    "b",
  );
  expect(params.reorderFriendIds).toBe("a");
  expect(JSON.parse(params.reorderLocationNames)).toEqual([
    "123 Front St, Toronto",
    "Café",
  ]);
});

test("To pay includes closed runs with unpaid shares and excludes the runner and settled balances", () => {
  const run = {
    order: { creatorId: "runner", status: "completed" },
    orderUsers: [
      { userId: "member", amountOwed: 123n, settlementStatus: "unpaid" },
    ],
  };
  expect(needsPayment(run, "member")).toBe(true);
  expect(needsPayment(run, "runner")).toBe(false);
  run.orderUsers[0].settlementStatus = "claimed";
  expect(needsPayment(run, "member")).toBe(true);
  for (const status of ["confirmed", "settled_in_person"]) {
    run.orderUsers[0].settlementStatus = status;
    expect(needsPayment(run, "member")).toBe(false);
  }
  run.orderUsers[0].settlementStatus = "unpaid";
  run.order.status = "cancelled";
  expect(needsPayment(run, "member")).toBe(false);
  run.order.status = "active";
  run.orderUsers[0].amountOwed = 0n;
  expect(needsPayment(run, "member")).toBe(false);
});

test("cents keep their precision and sign", () => {
  expect(formatCents(-1)).toBe("-$0.01");
  expect(formatCents(0n)).toBe("$0.00");
  expect(formatCents(9007199254740993n)).toBe("$90071992547409.93");
  expect(priceText(-100)).toBe("-1.00");
  expect(priceText(1250n)).toBe("12.50");
});

test("receipt matches consume each order line at most once", () => {
  const receipts = Array.from({ length: 3 }, () => ({
    name: " FISH   tacos ",
    quantity: 1,
    priceInCents: 550,
  }));
  const candidates = ["A", "B"].map((id) => ({
    id,
    text: "fish tacos",
    userName: id,
  }));
  expect(
    autoMatchReceiptItems(receipts, candidates).map(
      (m) => m.matchedOrderItemId,
    ),
  ).toEqual(["A", "B", null]);
  expect(calculateSimilarity("pizza", "piza")).toBeCloseTo(0.8);
  expect(calculateSimilarity("a", "b".repeat(65536))).toBe(0);
});

test("price fields accept decimal keypad input and never round fractional cents", () => {
  expect(priceInput("4.25")).toEqual({ value: "4.25", cents: 425 });
  expect(priceInput("2,5")).toEqual({ value: "2.5", cents: 250 });
  expect(priceInput(".07")?.cents).toBe(7);
  expect(priceInput("1.")?.cents).toBe(100);
  expect(priceInput("")?.cents).toBeNull();
  expect(priceInput("1.375")).toBeNull();
  expect(priceInput("4..5")).toBeNull();
});
