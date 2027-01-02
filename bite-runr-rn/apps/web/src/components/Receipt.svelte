<script lang="ts">
  import type { Snippet } from "svelte";
  import type { GuestOrder } from "../contract";
  import { money } from "./money";

  let {
    locations,
    prices = false,
    top,
    bottom,
  }: {
    locations: GuestOrder["locations"];
    prices?: boolean;
    top?: Snippet;
    bottom?: Snippet;
  } = $props();

  const stops = $derived(locations.filter((stop) => stop.items.length));
</script>

<div class="lift">
  <div class="paper">
    <div class="checks"></div>
    {@render top?.()}
    {#each stops as stop (stop.id)}
      <section aria-labelledby="receipt-{stop.id}">
        <h2 id="receipt-{stop.id}">{stop.name}</h2>
        <ul>
          {#each stop.items as item, i (i)}
            <li>
              <span>{item.text}</span>
              {#if prices}
                <span class="price">{item.price === null ? "No price" : money(item.price)}</span>
              {/if}
            </li>
          {/each}
        </ul>
      </section>
    {/each}
    {@render bottom?.()}
  </div>
</div>

<style>
  .lift {
    filter: drop-shadow(0 3px 2px rgb(83 28 16 / 0.16));
  }
  .paper {
    padding: 1.125rem 1.25rem 1.875rem;
    background: var(--card);
    /* Torn teeth, top and bottom. */
    mask:
      conic-gradient(from 135deg at top, transparent, #000 1deg 89deg, transparent 90deg) top / 1.125rem
        51% repeat-x,
      conic-gradient(from -45deg at bottom, transparent, #000 1deg 89deg, transparent 90deg) bottom /
        1.125rem 51% repeat-x;
  }
  .checks {
    margin: 0 -1.25rem 1.25rem;
  }
  section + section {
    margin-top: 1.25rem;
  }
  h2 {
    margin-bottom: 0.375rem;
    font-size: 1.125rem;
  }
  li {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 1rem;
    padding: 0.375rem 0;
    line-height: 1.35;
  }
  .price {
    flex: none;
    font: 600 1rem/1.35 var(--mono);
    font-variant-numeric: tabular-nums;
  }
</style>
