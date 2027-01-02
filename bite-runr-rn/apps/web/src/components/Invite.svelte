<script lang="ts">
  import MapPin from "@lucide/svelte/icons/map-pin";
  import type { GuestInvite } from "../contract";
  import Button from "./Button.svelte";
  import Notice from "./Notice.svelte";

  let {
    invite,
    busy,
    error,
    onjoin,
  }: {
    invite: GuestInvite;
    busy: boolean;
    error: string | null;
    onjoin: (name: string) => void;
  } = $props();

  let name = $state("");
  let missing = $state(false);

  function submit(event: SubmitEvent) {
    event.preventDefault();
    if (busy) return;
    missing = !name.trim();
    if (missing) document.getElementById("first-name")?.focus();
    else onjoin(name.trim());
  }
</script>

<form class="stack" novalidate onsubmit={submit}>
  <div class="intro">
    <h1 tabindex="-1">{invite.orderName}</h1>
    <p class="lede">{invite.runner} is picking up the food. Tell them what to get you.</p>
    {#if invite.locations.length}
      <ul aria-label="Stops">
        {#each invite.locations as location, i (i)}
          <li><MapPin size={17} aria-hidden="true" />{location}</li>
        {/each}
      </ul>
    {/if}
  </div>

  <div class="field">
    <label for="first-name">Your first name</label>
    <input
      id="first-name"
      bind:value={name}
      oninput={() => (missing = false)}
      readonly={busy}
      maxlength="40"
      autocomplete="given-name"
      autocapitalize="words"
      spellcheck="false"
      enterkeyhint="go"
      aria-invalid={missing ? "true" : undefined}
      aria-describedby={missing ? "name-error" : undefined}
    />
    {#if missing}
      <Notice id="name-error">Add your first name so {invite.runner} knows whose food is whose.</Notice>
    {/if}
  </div>

  {#if error}<Notice>{error}</Notice>{/if}
  <Button type="submit" {busy}>{busy ? "Joining…" : "Join the order"}</Button>
</form>

<style>
  ul {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin-top: 0.25rem;
  }
  li {
    display: flex;
    align-items: center;
    gap: 0.375rem;
    padding: 0.375rem 0.75rem 0.375rem 0.5rem;
    border-radius: 0.625rem;
    background: var(--paper-2);
    font-weight: 700;
  }
  li :global(svg) {
    flex: none;
  }
</style>
