<script lang="ts">
  import type { Snippet } from "svelte";
  import CircleAlert from "@lucide/svelte/icons/circle-alert";
  import Info from "@lucide/svelte/icons/info";

  let {
    children,
    tone = "error",
    id,
  }: { children: Snippet; tone?: "error" | "info"; id?: string } = $props();
</script>

<div {id} class={tone} role={tone === "error" ? "alert" : "status"}>
  {#if tone === "error"}
    <CircleAlert size={20} aria-hidden="true" />
  {:else}
    <Info size={20} aria-hidden="true" />
  {/if}
  <p>{@render children()}</p>
</div>

<style>
  div {
    display: flex;
    gap: 0.625rem;
    padding: 0.75rem 0.875rem;
    border-radius: 0.625rem;
    font-size: 1rem;
    font-weight: 600;
    line-height: 1.35;
  }
  div :global(svg) {
    flex: none;
    margin-top: 0.05rem;
  }
  .error {
    background: var(--coral-soft);
    color: var(--coral-ink);
  }
  .info {
    background: var(--yolk-soft);
  }
</style>
