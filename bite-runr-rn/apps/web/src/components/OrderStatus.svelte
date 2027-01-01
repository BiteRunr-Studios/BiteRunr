<script lang="ts">
  import Pencil from "@lucide/svelte/icons/pencil";
  import type { GuestOrder } from "../contract";
  import Button from "./Button.svelte";
  import Notice from "./Notice.svelte";
  import Receipt from "./Receipt.svelte";

  let {
    order,
    error,
    onchange,
  }: { order: GuestOrder; error: string | null; onchange: () => void } = $props();

  const hasItems = $derived(order.locations.some((stop) => stop.items.length));
  const copy = $derived.by(() => {
    if (order.phase === "cancelled")
      return {
        title: "This run was cancelled",
        body: `Check with ${order.runner} if you’re still hungry.`,
      };
    if (order.phase === "paused")
      return {
        title: "Ordering is paused",
        body: `${order.runner} isn’t taking changes right now. This page updates when there’s news.`,
      };
    return {
      title: `Order’s in, ${order.name}`,
      body: `${order.runner} can see your items. Your share shows up here once the receipt is sorted.`,
    };
  });
</script>

<div class="stack">
  <div class="intro">
    <h1 tabindex="-1">{copy.title}</h1>
    <p class="lede">{copy.body}</p>
  </div>

  {#if error}<Notice>{error}</Notice>{/if}

  {#if hasItems}<Receipt locations={order.locations} />{/if}

  {#if order.editable && order.phase !== "cancelled"}
    <Button variant="ghost" onclick={onchange}>
      <Pencil size={18} aria-hidden="true" />Change my order
    </Button>
  {/if}
</div>
