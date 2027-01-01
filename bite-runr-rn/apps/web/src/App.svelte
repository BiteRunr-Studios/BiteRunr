<script lang="ts">
  import { tick } from "svelte";
  import WifiOff from "@lucide/svelte/icons/wifi-off";
  import type { GuestActions, GuestDraft, GuestState } from "./contract";
  import Button from "./components/Button.svelte";
  import CodeEntry from "./components/CodeEntry.svelte";
  import Hero, { type HeroTone } from "./components/Hero.svelte";
  import Invite from "./components/Invite.svelte";
  import OrderEditor from "./components/OrderEditor.svelte";
  import OrderStatus from "./components/OrderStatus.svelte";
  import type { RunrMood } from "./components/Runr.svelte";
  import Share from "./components/Share.svelte";

  // `state` can't be a local name here: it would shadow the $state rune.
  let { state: guest, actions }: { state: GuestState; actions: GuestActions } = $props();

  // Set while the guest has the editor open or has unsent typing, so a pause
  // or a live update doesn't throw their work away.
  let editing = $state(false);

  type View = "loading" | "code" | "invite" | "edit" | "status" | "share" | "unavailable";
  const view = $derived.by((): View => {
    const { screen, order, invite } = guest;
    if (screen === "loading" || screen === "code") return screen;
    if (screen === "invite" && invite) return "invite";
    if (screen !== "order" || !order) return "unavailable";
    switch (order.phase) {
      case "ordering":
        return "edit";
      case "waiting":
      case "paused":
        return editing ? "edit" : "status";
      case "cancelled":
        return "status";
      default:
        return "share";
    }
  });
  const phase = $derived(guest.screen === "order" ? guest.order?.phase : undefined);
  const settled = $derived(
    view === "share" && (phase === "paid" || guest.order?.amount === 0),
  );

  const scene = $derived.by((): { tone: HeroTone; mood: RunrMood } => {
    if (view === "loading") return { tone: "orange", mood: "run" };
    if (view === "unavailable" || phase === "cancelled") return { tone: "soft", mood: "oops" };
    if (settled) return { tone: "mint", mood: "rest" };
    if (phase === "paused") return { tone: "soft", mood: "rest" };
    if (phase === "pending") return { tone: "yolk", mood: "rest" };
    if (view === "status") return { tone: "yolk", mood: "run" };
    return { tone: "orange", mood: view === "share" ? "rest" : "pose" };
  });

  const title = $derived(
    {
      loading: "Loading",
      code: "Enter your invite code",
      invite: guest.invite?.orderName,
      edit: "Your order",
      status: guest.order?.orderName,
      share: settled ? "All settled" : "Your share",
      unavailable: "Order unavailable",
    }[view],
  );

  // Move focus to the new heading when the view changes, but not on first load.
  let main: HTMLElement;
  let lastView: string | undefined;
  $effect(() => {
    const next = `${view}:${view === "edit" ? "" : (phase ?? "")}`;
    const changed = lastView !== undefined && lastView !== next;
    lastView = next;
    if (!changed) return;
    void tick().then(() => {
      main.querySelector("h1")?.focus({ preventScroll: true });
      window.scrollTo({ top: 0 });
    });
  });

  async function submit(draft: GuestDraft) {
    editing = true;
    await actions.submit(draft);
    if (!guest.error && !guest.offline) editing = false;
  }

  function reset() {
    editing = false;
    actions.reset();
  }
</script>

<svelte:head><title>{title} · BiteRunr</title></svelte:head>

<div class="shop">
  <Hero
    {...scene}
    order={guest.screen === "order" && guest.order
      ? { name: guest.order.orderName, runner: guest.order.runner }
      : null}
  />

  <main bind:this={main}>
    {#if guest.offline && view !== "unavailable"}
      <div class="offline" role="status">
        <WifiOff size={20} aria-hidden="true" />
        <p>{guest.order ? "Connection lost. This may be out of date." : "You’re not connected."}</p>
        <button type="button" class="text-button" onclick={actions.retry}>Try again</button>
      </div>
    {/if}

    {#if view === "loading"}
      <div class="intro" role="status">
        <h1 tabindex="-1">Finding your order…</h1>
      </div>
    {:else if view === "code"}
      <CodeEntry busy={guest.busy} error={guest.error} onlookup={actions.lookup} />
    {:else if view === "invite" && guest.invite}
      <Invite invite={guest.invite} busy={guest.busy} error={guest.error} onjoin={actions.join} />
    {:else if view === "edit" && guest.order}
      <OrderEditor
        order={guest.order}
        busy={guest.busy}
        error={guest.error}
        onedit={() => (editing = true)}
        onsubmit={submit}
        oncancel={phase === "ordering" ? undefined : () => (editing = false)}
      />
    {:else if view === "status" && guest.order}
      <OrderStatus order={guest.order} error={guest.error} onchange={() => (editing = true)} />
    {:else if view === "share" && guest.order}
      <Share order={guest.order} busy={guest.busy} error={guest.error} onpay={actions.pay} />
    {:else}
      <div class="stack">
        <div class="intro">
          <h1 tabindex="-1">
            {guest.offline ? "We can’t connect right now" : "We can’t open this order"}
          </h1>
          <p class="lede">
            {guest.error ??
              (guest.offline
                ? "Check your internet connection, then try again."
                : "The invite may have expired, or ordering may have closed. Ask your friend for a new link.")}
          </p>
        </div>
        <div class="choices">
          <Button busy={guest.busy} onclick={actions.retry}>Try again</Button>
          <Button variant="ghost" onclick={reset}>Enter a different code</Button>
        </div>
      </div>
    {/if}

    {#if (view === "invite" || guest.screen === "order") && view !== "unavailable"}
      <footer>
        <button type="button" class="text-button" onclick={reset}>
          {view === "invite" ? "Wrong order? Enter a different code" : "Open a different order"}
        </button>
      </footer>
    {/if}
  </main>
</div>

<style>
  .shop {
    min-height: 100dvh;
  }
  main {
    width: 100%;
    max-width: 35rem;
    margin: 0 auto;
    padding: 3rem 1.25rem max(1.5rem, env(safe-area-inset-bottom));
  }
  .offline {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.25rem 0.625rem;
    margin-bottom: 1.5rem;
    padding: 0.375rem 0.875rem;
    border-radius: 0.625rem;
    background: var(--paper-2);
    font-size: 1rem;
    font-weight: 600;
  }
  .offline :global(svg) {
    flex: none;
  }
  .offline p {
    flex: 1 1 10rem;
  }
  .choices {
    display: grid;
    gap: 0.875rem;
  }
  footer {
    margin-top: 1.5rem;
    text-align: center;
  }

  @media (min-width: 60rem) {
    .shop {
      display: grid;
      grid-template-columns: minmax(0, 5fr) minmax(0, 6fr);
    }
    main {
      align-self: center;
      max-width: 39rem;
      padding: 4rem 3rem 4rem 4rem;
    }
  }
</style>
