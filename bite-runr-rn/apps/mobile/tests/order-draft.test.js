import { afterEach, beforeEach, expect, mock, test } from "bun:test";
import { act, createElement, useLayoutEffect } from "react";
import { getFunctionName } from "convex/server";
import { reactRoot } from "./react-root";

const drafts = new Map();
mock.module("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: async (key) => drafts.get(key) ?? null,
    setItem: async (key, value) => drafts.set(key, value),
    removeItem: async (key) => drafts.delete(key),
  },
}));

// Mounted controls by label, and every line of text on screen.
const controls = new Map();
const texts = new Set();
function Control(props) {
  const label = props.label ?? props.accessibilityLabel;
  useLayoutEffect(() => {
    controls.set(label, props);
    return () => controls.delete(label);
  });
  return null;
}
function Text({ children }) {
  useLayoutEffect(() => {
    texts.add(children);
    return () => texts.delete(children);
  });
  return null;
}
const Group = ({ children }) => children;
const alerts = [];
mock.module("react-native", () => ({
  ActivityIndicator: () => null,
  Alert: { alert: (...args) => alerts.push(args) },
  Keyboard: { dismiss() {} },
  Platform: { OS: "ios" },
  Pressable: Group,
  ScrollView: Group,
  TextInput: Control,
  View: Group,
}));
mock.module("@/components/br", () => ({ BrButton: Control, BrText: Text }));
mock.module("@/lib/br-theme", () => ({ BR: {}, BR_FONT: {}, BR_RADIUS: {} }));
mock.module("../components/order/voice-order", () => ({
  VoiceOrder: () => createElement(Control, { label: "voice" }),
}));

let leaving;
const dispatch = mock();
mock.module("@react-navigation/native", () => ({
  useNavigation: () => ({ dispatch }),
  usePreventRemove: (prevent, callback) => {
    leaving = { prevent, back: () => callback({ data: { action: "back" } }) };
  },
}));

let saved;
let replace;
const calls = [];
mock.module("convex/react", () => ({
  // Bun shares module mocks between files, so keep the same exports in each.
  useAction: () => async () => {},
  useQuery: (_query, args) => (args === "skip" ? undefined : saved),
  useMutation: (reference) => async (args) => {
    const name = getFunctionName(reference);
    calls.push([name, args]);
    if (name === "orderItems:replaceForUserLocation") await replace(args);
  },
}));
const { OrderEditor } = await import("../components/order/order-editor");

const FIELD = "Your order from Deli, one item per line";
let root;
beforeEach(() => {
  root = reactRoot();
  saved = [];
  replace = async () => {};
});
afterEach(async () => {
  await root.close();
  drafts.clear();
  dispatch.mockClear();
  alerts.length = 0;
  calls.length = 0;
});

const show = ({ member = "sam", locked = false } = {}) =>
  root.render(
    createElement(OrderEditor, {
      key: member,
      compact: false,
      orderId: "order",
      orderUserId: member,
      locations: [{ id: "deli", name: "Deli" }],
      hasItems: saved.length > 0,
      locked,
    }),
  );
const hide = () => root.render(null);
const type = (text) => act(async () => controls.get(FIELD).onChangeText(text));
const typed = () => controls.get(FIELD)?.value;

test("an unsent order survives pickup starting, leaving and resuming", async () => {
  await show();
  await type("Soup\nChips");
  expect(leaving.prevent).toBe(true);

  await show({ locked: true });
  expect(controls.size).toBe(0);
  expect(texts).toContain("Not sent");
  expect(texts).toContain("Soup\nChips");
  // Leaving is allowed and a back action can’t send to a locked order.
  expect(leaving.prevent).toBe(false);
  await act(async () => leaving.back());
  expect(calls).toEqual([]);

  await hide();
  await show({ locked: true });
  expect(texts).toContain("Soup\nChips");
  await show();
  expect(typed()).toBe("Soup\nChips");
  expect(calls).toEqual([]);

  await act(async () => controls.get("Send my order · 2 items").onPress());
  expect(calls).toEqual([
    [
      "orderItems:replaceForUserLocation",
      { orderUserId: "sam", orderLocationId: "deli", text: "Soup\nChips" },
    ],
    ["orderUsers:setStatus", { orderId: "order", status: "done" }],
  ]);
  expect(drafts.size).toBe(0);
});

test("drafts belong to one member of one order", async () => {
  await show();
  await type("Soup");
  await show({ member: "alex" });
  expect(typed()).toBe("");
  await show();
  expect(typed()).toBe("Soup");
});

test("an old draft doesn’t replace items saved later elsewhere", async () => {
  await show();
  await type("Soup");
  await hide();
  saved = [{ orderLocationId: "deli", text: "Salad" }];
  await show();
  expect(typed()).toBe("Salad");
  expect(leaving.prevent).toBe(false);
});

test("a save rejected because pickup started keeps the draft", async () => {
  const pending = Promise.withResolvers();
  replace = () => pending.promise;
  await show();
  await type("Soup");
  await act(async () => leaving.back());
  await show({ locked: true });
  await act(async () => pending.reject(new Error("already started")));
  expect(dispatch).not.toHaveBeenCalled();
  expect(alerts[0].slice(0, 2)).toEqual([
    "Couldn’t save your order",
    "already started",
  ]);
  expect(texts).toContain("Soup");
  await show();
  expect(typed()).toBe("Soup");

  // Only an explicit discard removes it.
  await act(async () => alerts[0][2][1].onPress());
  expect(dispatch).toHaveBeenCalledWith("back");
  expect(drafts.size).toBe(0);
});

test("dictation closes at pickup and doesn’t reopen on resume", async () => {
  await show();
  await act(async () => controls.get("Say it instead").onPress());
  expect(controls.has("voice")).toBe(true);
  await show({ locked: true });
  await show();
  expect(controls.has("voice")).toBe(false);
});
