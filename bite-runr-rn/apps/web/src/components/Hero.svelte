<script lang="ts" module>
  export type HeroTone = "orange" | "yolk" | "mint" | "soft";
</script>

<script lang="ts">
  import Runr, { type RunrMood } from "./Runr.svelte";

  let {
    tone,
    mood,
    order,
  }: {
    tone: HeroTone;
    mood: RunrMood;
    // With an order the phone layout shrinks to a header, leaving room for the task.
    order: { name: string; runner: string } | null;
  } = $props();

  // A deli price-tag starburst.
  const burst = Array.from({ length: 44 }, (_, i) => {
    const angle = (i * Math.PI) / 22;
    const radius = i % 2 ? 84 : 97;
    return `${(100 + radius * Math.cos(angle)).toFixed(1)},${(100 + radius * Math.sin(angle)).toFixed(1)}`;
  }).join(" ");
</script>

<header class={[tone, { compact: order !== null }]}>
  <p class="wordmark">BiteRunr</p>
  <div class="art">
    <svg class="burst" viewBox="0 0 200 200" aria-hidden="true">
      <polygon points={burst} />
    </svg>
    <div class="runr"><Runr {mood} /></div>
  </div>
  {#if order}
    <div class="caption">
      <p class="name">{order.name}</p>
      <p class="runner">Runner · {order.runner}</p>
    </div>
  {:else}
    <p class="caption tagline">Good eats.<br />Even splits.</p>
  {/if}
  <div class="checks edge"></div>
</header>

<style>
  header {
    --tone: var(--orange);
    position: relative;
    display: grid;
    justify-items: center;
    padding: max(1rem, env(safe-area-inset-top)) 1.25rem 2rem;
    background: var(--tone);
    transition: background-color 400ms;
  }
  .yolk {
    --tone: var(--yolk);
  }
  .mint {
    --tone: var(--mint);
  }
  .soft {
    --tone: var(--orange-soft);
  }

  .wordmark {
    font-size: 2rem;
    font-weight: 800;
    line-height: 1.2;
    letter-spacing: -0.07em;
    text-shadow: 1px 2px 0 var(--paper);
    transform: rotate(-4deg) skewX(-7deg);
  }

  .art {
    position: relative;
    display: grid;
    width: min(64vw, 16rem);
    place-items: center;
    animation: arrive 620ms cubic-bezier(0.2, 1.2, 0.4, 1) backwards;
  }
  .burst {
    width: 86%;
    overflow: visible;
    fill: var(--paper);
    stroke: var(--ink);
    stroke-width: 2.4;
    stroke-linejoin: round;
  }
  .runr {
    position: absolute;
    width: 108%;
  }

  .tagline {
    display: none;
  }

  /* The checks hang over the paper below, like a counter edge. */
  .edge {
    --check: var(--tone);
    position: absolute;
    inset: 100% 0 auto;
  }

  .compact {
    grid-template: auto auto / minmax(0, 1fr) 7.25rem;
    justify-items: start;
    align-items: center;
    column-gap: 0.75rem;
    padding-bottom: 1rem;
  }
  .compact .wordmark {
    font-size: 1.5rem;
  }
  .compact .art {
    grid-area: 1 / 2 / 3 / 3;
    width: 100%;
  }
  .compact .caption {
    align-self: start;
    padding-top: 0.5rem;
  }
  .name {
    display: -webkit-box;
    overflow: hidden;
    font-size: 1.375rem;
    font-weight: 800;
    line-height: 1.1;
    letter-spacing: -0.03em;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
  }
  .runner {
    margin-top: 0.25rem;
    font-size: 1rem;
    font-weight: 600;
    line-height: 1.25;
  }

  @keyframes arrive {
    from {
      opacity: 0;
      transform: translateX(-2.5rem) rotate(-7deg);
    }
  }

  /* Short phones and open keyboards: keep the form in view. */
  @media (max-width: 59.99rem) and (max-height: 46rem) {
    header:not(.compact) .art {
      width: 9.5rem;
    }
  }

  @media (min-width: 60rem) {
    header,
    .compact {
      position: sticky;
      top: 0;
      grid-template: auto minmax(0, 1fr) auto / minmax(0, 1fr);
      justify-items: start;
      align-items: center;
      height: 100dvh;
      min-height: 34rem;
      padding: 2.25rem 2.5rem 2.5rem 3rem;
    }
    .wordmark,
    .compact .wordmark {
      font-size: 2.5rem;
    }
    .art,
    .compact .art {
      grid-area: 2 / 1;
      width: min(100%, 31rem, 56dvh);
      justify-self: center;
    }
    .tagline {
      display: block;
    }
    .tagline,
    .name {
      font-size: clamp(2.5rem, 4.4vw, 4.25rem);
      font-weight: 800;
      line-height: 0.95;
      letter-spacing: -0.05em;
    }
    .compact .caption {
      padding-top: 0;
    }
    .runner {
      margin-top: 0.75rem;
      font-size: 1.25rem;
    }
    .edge {
      inset: 0 auto 0 100%;
      width: 1rem;
      height: auto;
    }
  }
</style>
