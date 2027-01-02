import { createCtx } from "../../../../tests/guest-fixture";
import { afterEach, beforeEach, expect, mock, test } from "bun:test";
import { act, createElement } from "react";
import { reactRoot } from "../react-root";
import { getFunctionName } from "convex/server";

const alex = { id: "auth-alex", email: "alex@example.com" };
const sam = { id: "auth-sam", email: "sam@example.com" };
const granted = { status: "granted", granted: true, canAskAgain: true };
const blocked = { status: "denied", granted: false, canAskAgain: false };

let user;
let hasToken;
let permissions;
let getToken;
let register;
let calls;
let alerts;
let openSettings;
const listeners = new Set();

mock.module("react-native", () => ({
  Alert: { alert: (title) => alerts.push(title) },
  AppState: {
    addEventListener: (_event, listener) => {
      listeners.add(listener);
      return { remove: () => listeners.delete(listener) };
    },
  },
  InteractionManager: {
    runAfterInteractions: (run) => {
      run();
      return { cancel() {} };
    },
  },
  Linking: { openSettings: () => openSettings() },
  Platform: { OS: "ios" },
}));
mock.module("expo-router", () => ({ router: { push() {} } }));
mock.module("expo-device", () => ({ isDevice: true }));
mock.module("expo-constants", () => ({ default: {} }));
mock.module("expo-notifications", () => ({
  setNotificationHandler() {},
  addNotificationResponseReceivedListener: () => ({ remove() {} }),
  getPermissionsAsync: async () => permissions,
  requestPermissionsAsync: async () => permissions,
  getExpoPushTokenAsync: () => getToken(),
}));
mock.module("../../lib/convex-auth-context", () => ({
  useAuth: () => ({ isReady: true, isLoggedIn: !!user, user }),
}));
const mutations = {
  "pushNotifications:registerPushToken": (args) => {
    calls.push(["register", args]);
    return register();
  },
  "pushNotifications:unregisterPushToken": async (args) => {
    calls.push(["unregister", args]);
  },
};
mock.module("convex/react", () => ({
  useMutation: (fn) => mutations[getFunctionName(fn)],
  useQuery: (_fn, args) => (args === "skip" ? undefined : hasToken),
}));
mock.module("../../../../convex/authHelper", () => ({
  getUserId: async (ctx) => ctx.userId,
  ensureUser: async (ctx) => ctx.userId,
  requireUserId: async (ctx) => ctx.userId,
  requireUserIdWithSync: async (ctx) => ctx.userId,
}));
const { usePushNotifications } =
  await import("../../lib/hooks/use-push-notifications");
const { unregisterPushToken } =
  await import("../../../../convex/pushNotifications");

let root;
let enableAlerts;

function Hook() {
  enableAlerts = usePushNotifications();
  return null;
}
const render = () => root.render(createElement(Hook));
const signIn = (next) => {
  user = next;
  return render();
};
const activate = () =>
  act(async () => {
    for (const listener of [...listeners]) listener("active");
  });

beforeEach(() => {
  user = null;
  hasToken = false;
  permissions = granted;
  getToken = async () => ({ data: "phone" });
  register = async () => true;
  openSettings = async () => {};
  calls = [];
  alerts = [];
  root = reactRoot();
});
afterEach(async () => {
  await signIn(null);
  await root.close();
});

const registered = ["register", { token: "phone" }];
const unregistered = (owner) => [
  "unregister",
  { token: "phone", ownerEmail: owner.email },
];

test("signing out undoes a silent registration that is still in flight", async () => {
  const pending = Promise.withResolvers();
  register = () => pending.promise;
  await signIn(alex);
  expect(calls).toEqual([registered]);
  await signIn(null);
  expect(calls).toEqual([registered, unregistered(alex)]);
  await act(async () => pending.resolve(true));
  expect(calls).toHaveLength(2);
});

test("switching accounts cleans up the old one before registering the new one", async () => {
  const pending = Promise.withResolvers();
  register = () => pending.promise;
  await signIn(alex);
  await signIn(sam);
  expect(calls).toEqual([registered, unregistered(alex), registered]);
  await act(async () => pending.resolve(true));
  await signIn(null);
  expect(calls.slice(3)).toEqual([unregistered(sam)]);
});

test("a token that arrives after sign-out is never registered", async () => {
  const pending = Promise.withResolvers();
  getToken = () => pending.promise;
  await signIn(alex);
  await signIn(null);
  await act(async () => pending.resolve({ data: "phone" }));
  expect(calls).toEqual([]);
});

test("turning on alerts by hand stops at sign-out and never reaches the next account", async () => {
  permissions = { status: "undetermined", granted: false, canAskAgain: true };
  await signIn(alex);
  const pending = Promise.withResolvers();
  getToken = () => pending.promise;
  permissions = granted;
  let tap;
  await act(async () => {
    tap = enableAlerts();
  });
  await signIn(null);
  permissions = blocked;
  await signIn(sam);
  await act(async () => {
    pending.reject(new Error("offline"));
    await tap;
  });
  expect(calls).toEqual([]);
  expect(alerts).toEqual([]);
});

test("signing out undoes a registration started by hand", async () => {
  permissions = blocked;
  await signIn(alex);
  permissions = granted;
  const pending = Promise.withResolvers();
  register = () => pending.promise;
  let tap;
  await act(async () => {
    tap = enableAlerts();
  });
  await signIn(null);
  await act(async () => {
    pending.resolve(true);
    await tap;
  });
  expect(calls).toEqual([registered, unregistered(alex)]);
});

test("a remount still cleans up the previous account", async () => {
  await signIn(alex);
  await root.render(null);
  await signIn(sam);
  expect(calls).toEqual([registered, unregistered(alex), registered]);
});

test("returning from Settings registers once alerts are allowed", async () => {
  permissions = blocked;
  const settings = Promise.withResolvers();
  openSettings = () => settings.promise;
  await signIn(alex);
  let tap;
  await act(async () => {
    tap = enableAlerts();
  });
  await activate();
  expect(calls).toEqual([]);
  permissions = granted;
  await activate();
  expect(calls).toEqual([registered]);
  hasToken = true;
  await render();
  await activate();
  expect(calls).toEqual([registered]);
  await act(async () => {
    settings.resolve();
    await tap;
  });
});

test("unregistering leaves a token that moved to another account", async () => {
  const removed = [];
  const ctx = createCtx(
    {
      users: [
        { _id: "alex", email: alex.email },
        { _id: "sam", email: sam.email },
      ],
      devicePushTokens: [{ _id: "device", pushToken: "phone", userId: "sam" }],
    },
    null,
  );
  ctx.runMutation = async (_fn, args) => removed.push(args.userId);
  const unregister = (args) => unregisterPushToken._handler(ctx, args);
  await unregister({ token: "phone", ownerEmail: alex.email });
  expect(await ctx.db.get("device")).not.toBeNull();
  expect(removed).toEqual([]);
  await unregister({ token: "phone", ownerEmail: sam.email });
  expect(await ctx.db.get("device")).toBeNull();
  expect(removed).toEqual(["sam"]);
});
