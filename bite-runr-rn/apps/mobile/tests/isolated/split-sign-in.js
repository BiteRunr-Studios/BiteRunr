import { afterEach, beforeEach, expect, mock, test } from "bun:test";
import { act, createElement, Fragment, isValidElement } from "react";
import { reactRoot } from "../react-root";

let params;
let invite;
let friends;
let saved;
let controls;
let rows;

// Render elements only, and keep the latest props of anything with a label.
function elements(children) {
  return [children].flat(Infinity).filter(isValidElement);
}
function Mock({ children, ...props }) {
  const label = props.label ?? props.accessibilityLabel;
  if (label) controls.set(label, props);
  return createElement(Fragment, null, ...elements(children));
}
function FlatList({ data, renderItem, ListHeaderComponent }) {
  rows = new Map(
    data.map((item) => [item.id, renderItem({ item, index: 0 }).props]),
  );
  return createElement(Fragment, null, ListHeaderComponent);
}
function DeliBack({ onPress }) {
  controls.set("Back", { onPress });
  return null;
}

mock.module("react-native", () => ({
  ActivityIndicator: Mock,
  Alert: { alert() {} },
  FlatList,
  Keyboard: { dismiss() {} },
  KeyboardAvoidingView: Mock,
  Modal: Mock,
  Platform: { OS: "android" },
  Pressable: Mock,
  ScrollView: Mock,
  Share: {},
  TextInput: Mock,
  View: Mock,
}));
mock.module("react-native-safe-area-context", () => ({ SafeAreaView: Mock }));
mock.module("expo-linking", () => ({ openURL() {} }));
mock.module("expo-router", () => ({
  router: {
    dismissTo() {},
    setParams: (next) => {
      params = { ...params, ...next };
    },
  },
  useLocalSearchParams: () => params,
}));
mock.module("convex/react", () => ({
  useMutation: () => async (args) => saved.push(args),
  useQuery: () => friends,
}));
mock.module("../../components/br", () => ({
  BrAvatar: Mock,
  BrButton: Mock,
  BrIconButton: Mock,
  BrInput: Mock,
  BrText: Mock,
  DeliBack,
  DeliCheck: Mock,
  DeliReceipt: Mock,
  DeliRule: Mock,
  DeliWordmark: Mock,
  SandwichRunr: Mock,
  useBackInRow: () => true,
}));
mock.module("../../components/br/page", () => ({ DeliSheet: Mock }));
mock.module("../../components/br/sandwich-split", () => ({
  SandwichSplit: Mock,
}));
mock.module("../../components/auth/oauth-button", () => ({
  OAuthButton: Mock,
}));
mock.module("../../components/common/icon", () => ({ default: Mock }));
mock.module("../../lib/br-theme", () => ({ BR: {}, BR_FONT: {} }));
mock.module("../../lib/hooks/use-deli-layout", () => ({
  useDeliLayout: () => ({ width: 390, height: 844, fontScale: 1 }),
}));
mock.module("../../lib/invite-links", () => ({
  guestWebOrigin: "https://example.com",
}));
mock.module("../../lib/convex-auth-context", () => ({
  useAuth: () => ({
    isLoggedIn: true,
    pendingInvite: invite,
    setPendingInvite: (next) => {
      invite = next;
    },
  }),
}));
const { default: Split } = await import("../../app/split");
const { default: SignIn } = await import("../../app/(auth)/sign-in");

let root;
beforeEach(() => {
  params = {};
  invite = null;
  saved = [];
  root = reactRoot();
});
afterEach(async () => {
  await root.close();
});

// A new element each time, so changed mock data is picked up.
const render = (Screen) => {
  controls = new Map();
  return root.render(createElement(Screen));
};
const person = (id) => ({ id, firstName: id, lastName: "" });
const press = (props) => act(async () => props.onPress());
const checked = () =>
  [...rows].filter(([, p]) => p.accessibilityState.checked).map(([id]) => id);
const setFriends = (...ids) => {
  friends = ids.map(person);
  return render(Split);
};

async function openSheet() {
  await setFriends("a", "b", "c");
  await act(async () => controls.get("Bill total").onChangeText("30"));
  await press(controls.get("Add person"));
  await press(controls.get("Track who owes me"));
  await press(rows.get("a"));
  await press(rows.get("b"));
}
const save = () => controls.get("Save shared bill");

test("back leaves the sign-in form opened by a link or an invite", async () => {
  params = { form: "1" };
  invite = "ABCD1234";
  await render(SignIn);
  expect(controls.has("Continue with email")).toBe(true);
  await press(controls.get("Back"));
  await render(SignIn);
  expect(invite).toBeNull();
  expect(controls.has("Continue with email")).toBe(false);
  expect(controls.has("Split a bill")).toBe(true);
});

test("a friend who disappears frees their place in the split", async () => {
  await openSheet();
  expect(save().disabled).toBe(false);
  await setFriends("a", "c");
  expect(checked()).toEqual(["a"]);
  expect(save().disabled).toBe(true);
  await press(rows.get("c"));
  // Coming back later must not take the place again.
  await setFriends("a", "b", "c");
  expect(checked()).toEqual(["a", "c"]);
  await press(save());
  expect(saved[0].friendIds).toEqual(["a", "c"]);
});

test("a guest can take the place of a friend who disappears", async () => {
  await openSheet();
  await setFriends("a", "c");
  await act(async () => controls.get("Guest name").onChangeText("Robin"));
  await press(controls.get("Add guest"));
  await setFriends("a", "b", "c");
  await press(save());
  expect(saved[0]).toMatchObject({ friendIds: ["a"], guestNames: ["Robin"] });
});

test("a list that is reloading keeps the selection but blocks saving", async () => {
  await openSheet();
  friends = undefined;
  await render(Split);
  expect(save().disabled).toBe(true);
  await setFriends("a", "b", "c");
  expect(checked()).toEqual(["a", "b"]);
  expect(save().disabled).toBe(false);
});
