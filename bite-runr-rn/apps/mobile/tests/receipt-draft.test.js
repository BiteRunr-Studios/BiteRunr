import { afterEach, expect, mock, spyOn, test } from "bun:test";
import { act, createElement } from "react";
import { reactRoot } from "./react-root";

const drafts = new Map();
const storage = {
  getItem: async (key) => drafts.get(key),
  setItem: async (key, value) => drafts.set(key, value),
  removeItem: async (key) => drafts.delete(key),
};
mock.module("@react-native-async-storage/async-storage", () => ({
  default: storage,
}));
const asset = "data:image/jpeg;base64,YQ==";
let cancelled = false;
mock.module("expo-image-picker", () => ({
  requestCameraPermissionsAsync: async () => ({ status: "granted" }),
  launchCameraAsync: async () =>
    cancelled ? { canceled: true } : { assets: [{ uri: asset }] },
}));
mock.module("expo-image-manipulator", () => ({
  manipulateAsync: async () => ({ uri: asset }),
  SaveFormat: { JPEG: "jpeg" },
}));
const result = {
  success: true,
  items: [{ name: "Soup", priceInCents: 350, quantity: 1 }],
};
let parse = async () => result;
mock.module("convex/react", () => ({
  useAction: () => () => parse(),
  // Bun shares module mocks between files, so keep the same exports in each.
  useQuery: () => undefined,
  useMutation: () => async () => 'data:application/json,{"storageId":"test"}',
}));
const { useReceiptScanning } = await import("../hooks/useReceiptScanning");

const readDraft = storage.getItem;
let root;
afterEach(async () => {
  await root?.close();
  root = undefined;
  storage.getItem = readDraft;
  drafts.clear();
  cancelled = false;
  parse = async () => result;
});

// Render only the hook, without a native UI or real image upload.
function setup() {
  root = reactRoot();
  let current;
  function Review({ stop }) {
    current = useReceiptScanning(stop, "order", [
      { id: stop, text: "Soup", userName: "Sam" },
    ]);
    return null;
  }
  return {
    get review() {
      return current;
    },
    show: (stop) => root.render(createElement(Review, { stop })),
  };
}

test("review can resume, survive cancellation and discard only the current stop", async () => {
  const app = setup();
  await app.show("a");
  await act(() => app.review.startScan("camera"));
  expect(app.review.state).toBe("confirming");
  await act(() => app.review.updateMatch(0, "a", 599));
  await act(() => app.review.dismissScan());
  expect(app.review.hasDraft).toBe(true);
  cancelled = true;
  await act(() => app.review.startScan("camera"));
  expect(app.review.hasDraft).toBe(true);
  await app.show("b");
  expect(app.review.hasDraft).toBe(false);
  cancelled = false;
  await act(() => app.review.startScan("camera"));
  await act(() => app.review.dismissScan());
  await app.show("a");
  await act(() => app.review.resumeDraft());
  expect(app.review.matchedItems[0].manualPriceInCents).toBe(599);
  await act(() => app.review.dismissScan());
  await act(() => app.review.clearDraft());
  expect(app.review.hasDraft).toBe(false);
  expect([...drafts.keys()]).toEqual(["receipt-draft:b"]);
});

test("a late scan response never appears at a different stop", async () => {
  const app = setup();
  await app.show("a");
  const started = Promise.withResolvers();
  const parsed = Promise.withResolvers();
  parse = () => {
    started.resolve();
    return parsed.promise;
  };
  let scan;
  await act(async () => {
    scan = app.review.startScan("camera");
    await started.promise;
  });
  await app.show("b");
  await act(async () => {
    parsed.resolve(result);
    await scan;
  });
  expect(app.review.state).toBe("idle");
  expect(app.review.hasDraft).toBe(false);
  expect(drafts.size).toBe(0);
});

test("manual pricing restores zero values and receipt totals after leaving a stop", async () => {
  const app = setup();
  await app.show("a");
  await act(() => app.review.startManualEntry(null));
  await act(() => app.review.updatePrice("a", 0));
  await act(() => app.review.updateTotal(0));
  await act(() => app.review.dismissScan());
  await app.show("b");
  expect(app.review.hasDraft).toBe(false);
  await app.show("a");
  await act(() => app.review.resumeDraft());
  expect(app.review.manual).toBe(true);
  expect(app.review.prices.get("a")).toBe(0);
  expect(app.review.receiptTotal).toBe(0);
  await act(() => app.review.confirmMatches());
  expect(app.review.state).toBe("success");
  expect(drafts.size).toBe(0);
});

const savedDraft = (price) =>
  JSON.stringify({
    manual: true,
    prices: { a: price },
    parsedItems: [],
    matchedItems: [],
    receiptStoreName: null,
    receiptTotal: 900,
    savedAt: Date.now(),
  });

// Hold each storage read until the test releases it.
function holdReads() {
  const reads = [];
  storage.getItem = (key) => {
    const read = Promise.withResolvers();
    reads.push({
      finish: () => act(async () => read.resolve(drafts.get(key))),
      fail: () => act(async () => read.reject(new Error("unreadable"))),
    });
    return read.promise;
  };
  return reads;
}

test("pricing waits for the saved draft and never replaces it", async () => {
  drafts.set("receipt-draft:a", savedDraft(725));
  const reads = holdReads();
  const app = setup();
  await app.show("a");
  expect(app.review.ready).toBe(false);
  const early = app.review.startManualEntry;
  await act(() => early(null));
  await act(() => app.review.startScan("camera"));
  await act(() => app.review.clearDraft());
  expect(app.review.state).toBe("idle");
  expect(JSON.parse(drafts.get("receipt-draft:a")).prices.a).toBe(725);

  await reads[0].finish();
  expect(app.review.ready).toBe(true);
  expect(app.review.hasDraft).toBe(true);
  // Opening manual entry after the read continues the saved prices.
  await act(() => app.review.startManualEntry(null));
  expect(app.review.state).toBe("confirming");
  expect(app.review.prices.get("a")).toBe(725);
  expect(app.review.receiptTotal).toBe(900);
  expect(JSON.parse(drafts.get("receipt-draft:a")).prices.a).toBe(725);
});

test("a slow read from an earlier visit can’t unlock or fill a stop", async () => {
  drafts.set("receipt-draft:a", savedDraft(725));
  const reads = holdReads();
  const app = setup();
  await app.show("a");
  await app.show("b");
  await app.show("a");
  await reads[0].finish();
  expect(app.review.ready).toBe(false);
  expect(app.review.hasDraft).toBe(false);
  await reads[2].finish();
  expect(app.review.ready).toBe(true);
  expect(app.review.prices.get("a")).toBe(725);
});

test("prices can still be typed when the saved draft can’t be read", async () => {
  const logged = spyOn(console, "error").mockImplementation(() => {});
  const reads = holdReads();
  const app = setup();
  await app.show("a");
  await reads[0].fail();
  await act(() => app.review.startManualEntry(500));
  expect(app.review.state).toBe("confirming");
  expect(app.review.receiptTotal).toBe(500);
  expect(logged).toHaveBeenCalledTimes(1);
  logged.mockRestore();
});
