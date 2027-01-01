<script lang="ts">
  import { tick, untrack } from "svelte";
  import Plus from "@lucide/svelte/icons/plus";
  import X from "@lucide/svelte/icons/x";
  import type { GuestDraft, GuestOrder } from "../contract";
  import Button from "./Button.svelte";
  import { itemCount } from "./money";
  import Notice from "./Notice.svelte";

  const MAX_ITEMS = 25;
  const MAX_LENGTH = 200;

  let {
    order,
    busy,
    error,
    onedit,
    onsubmit,
    oncancel,
  }: {
    order: GuestOrder;
    busy: boolean;
    error: string | null;
    onedit: () => void;
    onsubmit: (draft: GuestDraft) => void;
    // Only set when there is a submitted order to go back to.
    oncancel?: () => void;
  } = $props();

  type Row = { key: number; text: string };
  let nextKey = 0;
  const row = (text = ""): Row => ({ key: nextKey++, text });

  // Start from the saved order once. Live updates must not overwrite typing.
  const drafts = $state<Record<string, Row[]>>(
    untrack(() =>
      Object.fromEntries(
        order.locations.map(({ id, items }) => [
          id,
          items.length ? items.map((item) => row(item.text)) : [row()],
        ]),
      ),
    ),
  );

  // The stop whose last pasted list ran past the limit.
  let overflowed = $state<string | null>(null);

  const locked = $derived(!order.editable);

  // A paused order only lists stops with saved items. Keep showing the rest, or
  // anything typed there would disappear.
  let stops = $state.raw(untrack(() => order.locations));
  $effect.pre(() => {
    if (order.editable) stops = order.locations;
  });
  let empty = $state(false);
  const draft = $derived<GuestDraft>(
    stops.map(({ id }) => ({
      id,
      items: (drafts[id] ?? []).map(({ text }) => text.trim()).filter(Boolean),
    })),
  );
  const count = $derived(draft.reduce((total, stop) => total + stop.items.length, 0));

  async function focusRow(key: number, caret = 0) {
    await tick();
    const field = document.getElementById(`item-${key}`);
    if (!(field instanceof HTMLTextAreaElement)) return;
    field.focus();
    field.setSelectionRange(caret, caret);
  }

  function add(stopId: string) {
    const added = row();
    drafts[stopId] = [...(drafts[stopId] ?? []), added];
    void focusRow(added.key);
  }

  function remove(stopId: string, index: number) {
    const rows = drafts[stopId];
    rows.splice(index, 1);
    if (!rows.length) rows.push(row());
    overflowed = null;
    onedit();
  }

  // Focus the add button, not a field, so a tap doesn't open the phone keyboard.
  async function removeByButton(stopId: string, index: number) {
    remove(stopId, index);
    await tick();
    document.getElementById(`add-${stopId}`)?.focus();
  }

  // Enter and pasted lists both arrive as line breaks. Each line is an item.
  function edit(stopId: string, index: number, field: HTMLTextAreaElement) {
    const rows = drafts[stopId];
    const room = MAX_ITEMS - rows.length;
    // A full stop has nowhere to put new lines, so keep the text together.
    const lines = room > 0 ? field.value.split(/\r?\n/) : [field.value.replace(/\s*\n\s*/g, " ")];
    const [first, ...rest] = lines.map((text) =>
      text.replace(/\p{Cc}+/gu, " ").slice(0, MAX_LENGTH),
    );
    rows[index].text = first;
    empty = false;
    if (field.value !== first) field.value = first;
    onedit();
    if (!rest.length || (!first.trim() && rest.every((text) => !text.trim()))) return;
    const added = rest.slice(0, room).map((text) => row(text));
    rows.splice(index + 1, 0, ...added);
    overflowed = rest.length > room ? stopId : null;
    const last = added[added.length - 1];
    void focusRow(last.key, added.length === 1 ? 0 : last.text.length);
  }

  function keydown(event: KeyboardEvent, stopId: string, index: number) {
    if (event.key !== "Backspace" || drafts[stopId][index].text || drafts[stopId].length === 1)
      return;
    event.preventDefault();
    remove(stopId, index);
    const target = drafts[stopId][Math.max(0, index - 1)];
    void focusRow(target.key, target.text.length);
  }

  function submit(event: SubmitEvent) {
    event.preventDefault();
    if (busy || locked || !stops.length) return;
    empty = !count;
    if (empty) void focusRow(drafts[stops[0].id]?.[0]?.key ?? -1);
    else onsubmit(draft);
  }
</script>

<form class="stack" novalidate onsubmit={submit}>
  <div class="intro">
    <h1 tabindex="-1">What are you having, {order.name}?</h1>
    <p class="lede">
      Put each item on its own line, with any changes. Prices come later, from the receipt.
    </p>
  </div>

  {#if locked}
    <Notice tone="info">
      Ordering is paused, so you can’t send this yet. Keep this page open and your items will stay
      here.
    </Notice>
  {/if}

  {#each stops as stop, stopIndex (stop.id)}
    {const rows = $derived(drafts[stop.id] ?? [])}
    {const filled = $derived(draft[stopIndex].items.length)}
    <section aria-labelledby="stop-{stop.id}">
      <div class="checks"></div>
      <header>
        <h2 id="stop-{stop.id}">{stop.name}</h2>
        {#if filled}<span>{itemCount(filled)}</span>{/if}
      </header>
      <ol>
        {#each rows as item, index (item.key)}
          <li>
            <span class="number" aria-hidden="true">{index + 1}</span>
            <textarea
              id="item-{item.key}"
              rows="1"
              value={item.text}
              oninput={(event) => edit(stop.id, index, event.currentTarget)}
              onkeydown={(event) => keydown(event, stop.id, index)}
              readonly={busy || locked}
              placeholder={index === 0 ? "Turkey club, no mayo" : ""}
              aria-label="Item {index + 1} from {stop.name}"
              enterkeyhint="next"
            ></textarea>
            {#if rows.length > 1 || item.text}
              <button
                type="button"
                class="remove"
                disabled={busy || locked}
                aria-label="Remove {item.text.trim() || `item ${index + 1}`}"
                onclick={() => removeByButton(stop.id, index)}
              >
                <X size={20} aria-hidden="true" />
              </button>
            {/if}
            {#if item.text.length >= MAX_LENGTH}
              <p class="limit" role="status">That’s the {MAX_LENGTH}-character limit for one item.</p>
            {/if}
          </li>
        {/each}
      </ol>
      {#if rows.length >= MAX_ITEMS}
        <p class="full" role="status">
          That’s the {MAX_ITEMS}-item limit for one stop.
          {#if overflowed === stop.id}The rest of your list was left off.{/if}
        </p>
      {:else}
        <button
          type="button"
          class="add"
          id="add-{stop.id}"
          disabled={busy || locked}
          aria-label="Add an item from {stop.name}"
          onclick={() => add(stop.id)}
        >
          <Plus size={20} aria-hidden="true" />Add an item
        </button>
      {/if}
    </section>
  {:else}
    <Notice tone="info">{order.runner} hasn’t added any stops yet.</Notice>
  {/each}

  <div class="send">
    {#if empty}
      <Notice>Add an item before sending.</Notice>
    {:else if error}
      <Notice>{error}</Notice>
    {/if}
    {#if stops.length}
      <Button type="submit" {busy} disabled={locked}>
        {#if busy}
          Sending…
        {:else if count}
          Send {itemCount(count)} to {order.runner}
        {:else}
          Send to {order.runner}
        {/if}
      </Button>
    {/if}
    {#if oncancel && !busy}
      <button type="button" class="text-button" onclick={oncancel}>Discard changes</button>
    {/if}
  </div>
</form>

<style>
  section {
    overflow: hidden;
    border: 2px solid var(--ink);
    border-radius: 1rem;
    background: var(--card);
  }
  header {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 1rem;
    padding: 0.875rem 1rem 0.75rem;
  }
  header span {
    flex: none;
    color: var(--ink-2);
    font: 600 0.875rem/1 var(--mono);
  }

  ol {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    display: grid;
    grid-template-columns: 2.75rem minmax(0, 1fr) 2.75rem;
    align-items: start;
    border-top: 1.5px dashed var(--line);
  }
  li:focus-within {
    background: var(--yolk-soft);
  }
  .number {
    padding-top: 1.0625rem;
    color: var(--ink-3);
    font: 600 0.875rem/1.25rem var(--mono);
    text-align: center;
  }
  textarea {
    display: block;
    width: 100%;
    min-height: 3.25rem;
    padding: 0.8125rem 0;
    border: 0;
    background: none;
    font-size: 1.125rem;
    font-weight: 600;
    line-height: 1.625rem;
    resize: none;
    field-sizing: content;
  }
  /* The whole row lights up, with a bar that doesn't rely on the tint. */
  textarea:focus-visible {
    outline: none;
  }
  li:has(textarea:focus-visible) {
    box-shadow: inset 5px 0 0 var(--orange-deep);
  }
  .limit {
    grid-column: 2 / -1;
    padding-bottom: 0.75rem;
  }
  .limit,
  .full {
    color: var(--ink-2);
    font-size: 0.9375rem;
    font-weight: 600;
  }
  .full {
    padding: 0.875rem 1rem;
    border-top: 1.5px dashed var(--line);
  }

  .remove,
  .add {
    display: flex;
    align-items: center;
    border: 0;
    background: none;
  }
  .remove {
    width: 2.75rem;
    height: 3.25rem;
    justify-content: center;
    color: var(--ink-2);
  }
  .add {
    width: 100%;
    min-height: 3.25rem;
    gap: 0.75rem;
    padding: 0 0.75rem;
    border-top: 1.5px dashed var(--line);
    font-weight: 700;
  }
  .remove:hover,
  .add:hover {
    background: var(--orange-tint);
  }
  .remove:focus-visible,
  .add:focus-visible {
    outline-offset: -5px;
    border-radius: 0.875rem;
  }
  .remove:disabled,
  .add:disabled {
    cursor: not-allowed;
    opacity: 0.45;
  }

  .send {
    display: grid;
    gap: 0.625rem;
    justify-items: center;
    margin: 0 -0.25rem;
    padding: 0.75rem 0.25rem max(1rem, env(safe-area-inset-bottom));
  }
  .send > :global(div) {
    width: 100%;
  }
</style>
