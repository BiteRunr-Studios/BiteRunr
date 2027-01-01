<script lang="ts">
  import type { Snippet } from "svelte";

  let {
    children,
    onclick,
    type = "button",
    variant = "primary",
    busy = false,
    disabled = false,
  }: {
    children: Snippet;
    onclick?: () => void;
    type?: "button" | "submit";
    variant?: "primary" | "ghost";
    busy?: boolean;
    disabled?: boolean;
  } = $props();
</script>

<!-- While busy the button stays focusable, so keyboard users keep their place. -->
<button
  {type}
  {disabled}
  class={variant}
  aria-disabled={busy || undefined}
  aria-busy={busy || undefined}
  onclick={(event) => {
    if (busy) event.preventDefault();
    else onclick?.();
  }}
>
  {#if busy}<span class="spinner" aria-hidden="true"></span>{/if}
  {@render children()}
</button>

<style>
  button {
    display: flex;
    width: 100%;
    min-height: 3.75rem;
    align-items: center;
    justify-content: center;
    gap: 0.625rem;
    padding: 0.75rem 1.25rem;
    border: 2px solid var(--ink);
    border-radius: 0.8125rem;
    font-size: 1.125rem;
    font-weight: 700;
    line-height: 1.2;
    transition:
      translate 90ms,
      box-shadow 90ms,
      background-color 140ms;
  }
  .primary {
    background: var(--orange);
    color: #3b160e;
    box-shadow: 0 4px 0 var(--ink);
  }
  .primary:hover {
    background: #ff7d3a;
  }
  .primary:active {
    translate: 0 4px;
    box-shadow: 0 0 0 var(--ink);
  }
  .ghost {
    min-height: 3.25rem;
    background: transparent;
  }
  .ghost:hover {
    background: var(--paper-2);
  }
  button:disabled {
    cursor: not-allowed;
    opacity: 0.5;
  }
  button[aria-busy] {
    cursor: progress;
  }
  .spinner {
    width: 1.125rem;
    height: 1.125rem;
    flex: none;
    border: 3px solid rgb(83 28 16 / 0.3);
    border-top-color: var(--ink);
    border-radius: 50%;
    animation: spin 0.8s linear infinite;
  }
  @keyframes spin {
    to {
      rotate: 1turn;
    }
  }
</style>
