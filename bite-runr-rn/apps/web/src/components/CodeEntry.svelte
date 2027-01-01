<script lang="ts">
  import ArrowRight from "@lucide/svelte/icons/arrow-right";
  import Button from "./Button.svelte";
  import Notice from "./Notice.svelte";

  let {
    busy,
    error,
    onlookup,
  }: { busy: boolean; error: string | null; onlookup: (code: string) => void } = $props();

  let code = $state("");
  let localError = $state<string | null>(null);
  // Hide the last lookup's error as soon as the code changes.
  let edited = $state(false);
  const message = $derived(localError ?? (edited ? null : error));

  function edit(event: Event & { currentTarget: HTMLInputElement }) {
    const input = event.currentTarget;
    const link = input.value.trim().match(/[/#=]([a-z0-9]{8})\/?$/i);
    const next = (link?.[1] ?? input.value.replace(/[^a-z0-9]/gi, "").slice(0, 8)).toUpperCase();
    if (next !== input.value) {
      const caret = link ? next.length : (input.selectionStart ?? next.length);
      input.value = next;
      input.setSelectionRange(caret, caret);
    }
    code = next;
    localError = null;
    edited = true;
  }

  function submit(event: SubmitEvent) {
    event.preventDefault();
    if (busy) return;
    if (code.length !== 8) {
      localError = "Invite codes have 8 letters and numbers.";
      document.getElementById("code")?.focus();
      return;
    }
    edited = false;
    onlookup(code);
  }
</script>

<form class="stack" novalidate onsubmit={submit}>
  <div class="intro">
    <h1 tabindex="-1">Get in on the order</h1>
    <p class="lede">Got a code from a friend? Add your food to their run. You don’t need an account.</p>
  </div>

  <div class="field">
    <label for="code">Invite code or link</label>
    <input
      id="code"
      value={code}
      oninput={edit}
      readonly={busy}
      placeholder="AB2CDEFG"
      autocomplete="off"
      autocapitalize="characters"
      autocorrect="off"
      spellcheck="false"
      enterkeyhint="go"
      aria-invalid={message ? "true" : undefined}
      aria-describedby={message ? "code-error" : undefined}
    />
    {#if message}<Notice id="code-error">{message}</Notice>{/if}
  </div>

  <Button type="submit" {busy}>
    {busy ? "Finding the order…" : "Find the order"}
    {#if !busy}<ArrowRight size={21} aria-hidden="true" />{/if}
  </Button>
</form>

<style>
  .field input {
    height: 5rem;
    padding: 0 0.5rem 0 calc(0.5rem + 0.14em);
    font-family: var(--mono);
    font-size: clamp(1.625rem, 8.4vw, 2.5rem);
    font-weight: 700;
    letter-spacing: 0.14em;
    text-align: center;
  }
</style>
