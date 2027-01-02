import { ConvexClient } from "convex/browser";
import { ConvexError } from "convex/values";
import { api } from "../../../convex/_generated/api";
import type { GuestActions, GuestState } from "./contract";
import { checkoutUrl, createToken, entry } from "./links";

export function guest(url?: string) {
  const state = $state<GuestState>({
    screen: "loading",
    offline: !navigator.onLine,
    busy: false,
    error: null,
    invite: null,
    order: null,
  });
  let client: ConvexClient | undefined;
  let stop: (() => void) | undefined;
  let token = "";
  let generation = 0;

  function unavailable(error: string | null = null) {
    state.screen = "unavailable";
    state.error = error;
    state.order = null;
    state.invite = null;
  }

  function connect() {
    if (!url)
      throw new ConvexError(
        "Guest ordering isn’t configured yet. Please contact your runner.",
      );
    if (!client) {
      client = new ConvexClient(url);
      const timer = window.setTimeout(() => {
        if (!client?.connectionState().isWebSocketConnected)
          state.offline = true;
      }, 8000);
      client.subscribeToConnectionState(
        ({ isWebSocketConnected, hasEverConnected }) => {
          if (isWebSocketConnected) window.clearTimeout(timer);
          if (isWebSocketConnected || hasEverConnected)
            state.offline = !isWebSocketConnected;
        },
      );
    }
    return client;
  }

  async function perform(work: (client: ConvexClient) => Promise<void>) {
    if (state.busy) return;
    const current = generation;
    state.busy = true;
    state.error = null;
    try {
      if (!navigator.onLine || state.offline)
        throw new ConvexError("Reconnect and try again.");
      await work(connect());
    } catch (error) {
      if (current !== generation) return;
      const message =
        error instanceof ConvexError && typeof error.data === "string"
          ? error.data
          : "Something went wrong. Please try again.";
      if (state.screen === "loading") unavailable(message);
      else state.error = message;
    } finally {
      if (current === generation) state.busy = false;
    }
  }

  function watch(client: ConvexClient, key: string) {
    stop?.();
    token = key;
    state.screen = "loading";
    stop = client.onUpdate(
      api.guests.view,
      { token: key },
      (order) => {
        if (!order)
          return unavailable(
            "This private link is no longer available. Ask the runner to share your bill again.",
          );
        state.order = order;
        state.screen = "order";
        state.error = null;
      },
      () => unavailable("We couldn’t load your share. Try again."),
    );
  }

  async function lookup(code: string) {
    const current = generation;
    await perform(async (client) => {
      const saved = localStorage.getItem(`guest:${code}`);
      const previous =
        saved && (await client.query(api.guests.view, { token: saved }));
      if (current !== generation) return;
      if (saved && previous) {
        history.replaceState(null, "", `/join/${code}`);
        return watch(client, saved);
      }
      if (saved) localStorage.removeItem(`guest:${code}`);
      const invite = await client.query(api.guests.preview, { code });
      if (current !== generation) return;
      if (!invite) {
        if (state.screen === "code")
          state.error =
            "That code isn’t available. Ask your friend for a new invite.";
        else unavailable();
        return;
      }
      history.replaceState(null, "", `/join/${code}`);
      state.invite = invite;
      state.screen = "invite";
    });
  }

  function start() {
    const route = entry(new URL(location.href));
    if (route.kind === "code") {
      state.screen = "code";
      return;
    }
    if (route.kind === "invalid") return unavailable();
    if (route.kind === "join") return void lookup(route.code);
    void perform(async (client) => {
      // A receipt link is a bearer capability. Strip it before displaying a
      // page or redirecting. Keep private access within this tab on reload.
      const key =
        route.kind === "return"
          ? sessionStorage.getItem("checkout")
          : route.token ||
            (history.state?.bill && sessionStorage.getItem("bill"));
      if (!key) return unavailable();
      sessionStorage.setItem("bill", key);
      history.replaceState({ bill: true }, "", "/bill");
      watch(client, key);
      if (route.kind === "return") {
        const current = generation;
        await client.action(api.guestCheckout.resume, {
          token: key,
          cancel: route.cancel,
        });
        if (
          current === generation &&
          sessionStorage.getItem("checkout") === key
        )
          sessionStorage.removeItem("checkout");
      }
    });
  }

  const actions: GuestActions = {
    lookup,
    async join(name) {
      const code = state.invite?.code;
      if (!code) return;
      const current = generation;
      await perform(async (client) => {
        const storageKey = `guest:${code}`;
        const key = localStorage.getItem(storageKey) || createToken();
        // Persist before joining so a lost response never creates a second member.
        localStorage.setItem(storageKey, key);
        await client.mutation(api.guests.join, { code, name, token: key });
        if (current === generation) watch(client, key);
      });
    },
    async submit(locations) {
      await perform(async (client) => {
        await client.mutation(api.guests.submit, { token, locations });
      });
    },
    async pay() {
      const order = state.order;
      if (!order?.canPay) return;
      const current = generation;
      await perform(async (client) => {
        sessionStorage.setItem("checkout", token);
        const redirect = await client.action(api.guestCheckout.start, {
          token,
          expectedTotal: order.amount + order.fee,
        });
        if (redirect && current === generation)
          location.assign(checkoutUrl(redirect));
      });
    },
    retry() {
      if (state.order && !state.offline) return watch(connect(), token);
      location.reload();
    },
    reset() {
      generation++;
      stop?.();
      token = "";
      sessionStorage.removeItem("bill");
      sessionStorage.removeItem("checkout");
      history.replaceState(null, "", "/");
      Object.assign(state, {
        screen: "code",
        order: null,
        invite: null,
        error: null,
        busy: false,
      });
    },
  };
  window.addEventListener("offline", () => {
    state.offline = true;
  });
  window.addEventListener("online", () => {
    state.offline = false;
  });
  start();
  return { state, actions };
}
