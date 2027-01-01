import { afterEach, expect, mock, test } from "bun:test";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";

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
  useMutation: () => async () => 'data:application/json,{"storageId":"test"}',
}));
const { useReceiptScanning } = await import("../hooks/useReceiptScanning");

const previousWindow = globalThis.window;
const previousActEnvironment = globalThis.IS_REACT_ACT_ENVIRONMENT;
let root;
afterEach(async () => {
  await act(() => root?.unmount());
  globalThis.window = previousWindow;
  globalThis.IS_REACT_ACT_ENVIRONMENT = previousActEnvironment;
  drafts.clear();
  cancelled = false;
  parse = async () => result;
});

// Render only the hook, without a native UI or real image upload.
function setup() {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  globalThis.window = { HTMLIFrameElement: class {}, document: {} };
  const doc = { nodeType: 9, addEventListener() {} };
  root = createRoot({
    nodeType: 1,
    tagName: "DIV",
    ownerDocument: doc,
    addEventListener() {},
  });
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
    show: (stop) =>
      act(async () => root.render(createElement(Review, { stop }))),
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
