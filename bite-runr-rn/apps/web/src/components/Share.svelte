<script lang="ts">
  import CreditCard from "@lucide/svelte/icons/credit-card";
  import type { GuestOrder } from "../contract";
  import Button from "./Button.svelte";
  import { money } from "./money";
  import Notice from "./Notice.svelte";
  import Receipt from "./Receipt.svelte";

  let {
    order,
    busy,
    error,
    onpay,
  }: { order: GuestOrder; busy: boolean; error: string | null; onpay: () => void } = $props();

  const free = $derived(order.amount === 0);
  const paid = $derived(order.phase === "paid");
  const pending = $derived(order.phase === "pending");
  // Only card payments carry the fee.
  const byCard = $derived(
    !free && !order.paidInPerson && (paid || pending || order.canPay),
  );
  const cardTotal = $derived(order.amount + order.fee);

  const items = $derived(order.locations.flatMap((stop) => stop.items));
  const unpriced = $derived(items.some((item) => item.price === null));
  // The share includes a slice of the receipt's tax and other charges.
  const extras = $derived(order.amount - items.reduce((sum, item) => sum + (item.price ?? 0), 0));
  const extrasLabel = $derived(
    !items.length
      ? "Your part of the bill"
      : unpriced
        ? "Tax and unpriced items"
        : extras > 0
          ? "Tax and extras"
          : "Adjustment",
  );

  const copy = $derived.by(() => {
    if (free) return { title: "You’re all set", body: `You don’t owe ${order.runner} anything.` };
    if (paid)
      return {
        title: `All square, ${order.name}`,
        body: order.paidInPerson
          ? `${order.runner} has you down as paid in person.`
          : "Test payment confirmed. No money moved.",
      };
    if (pending)
      return {
        title: "Checking your payment",
        body: order.canPay
          ? "If you finished checkout, you don’t need to pay again. This page updates once it’s confirmed."
          : `Please check with ${order.runner} before paying again. Your card payment hasn’t been confirmed yet.`,
      };
    return {
      title: "Here’s your share",
      body: order.canPay
        ? `Try a test checkout, or pay ${order.runner} directly.`
        : `Pay ${order.runner} directly. Card payment isn’t available right now.`,
    };
  });
</script>

<div class="stack">
  <div class="intro">
    <h1 tabindex="-1">{copy.title}</h1>
    <p class="lede">{copy.body}</p>
  </div>

  <Receipt locations={order.locations} prices>
    {#snippet top()}
      <div class="balance">
        <div>
          <p>{free ? "Your share" : paid ? (byCard ? "Test total" : "You paid") : pending ? "Card payment" : `You owe ${order.runner}`}</p>
          <p class="amount">{money((paid || pending) && byCard ? cardTotal : order.amount)}</p>
        </div>
        {#if paid && !free}<span class="stamp" aria-hidden="true">{byCard ? "Test" : "Paid"}</span>{/if}
      </div>
    {/snippet}
    {#snippet bottom()}
      <dl>
        {#if extras !== 0}
          <div><dt>{extrasLabel}</dt><dd>{money(extras)}</dd></div>
        {/if}
        <div class="total"><dt>Your share</dt><dd>{money(order.amount)}</dd></div>
        {#if byCard && order.fee > 0}
          <div><dt>Card fee</dt><dd>{money(order.fee)}</dd></div>
          <div class="total"><dt>Total by card</dt><dd>{money(cardTotal)}</dd></div>
        {/if}
      </dl>
    {/snippet}
  </Receipt>

  {#if error}<Notice>{error}</Notice>{/if}

  {#if !free && !paid && order.canPay}
    <div class="pay">
      {#if pending}
        <p>Left checkout before paying?</p>
        <Button variant="ghost" {busy} onclick={onpay}>
          {busy ? "Opening checkout…" : "Go back to checkout"}
        </Button>
      {:else}
        <Button {busy} onclick={onpay}>
          {#if busy}
            Opening checkout…
          {:else}
            <CreditCard size={21} aria-hidden="true" />Pay {money(cardTotal)} by card
          {/if}
        </Button>
        <p>Test checkout only. No money will move.</p>
      {/if}
    </div>
  {:else if order.phase === "due" && !free}
    <Notice tone="info">
      This page will show you as paid once {order.runner} marks it.
    </Notice>
  {/if}
</div>

<style>
  .balance {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem 1rem;
    margin-bottom: 1.25rem;
    padding-bottom: 1.25rem;
    border-bottom: 2px dashed var(--line);
  }
  .balance p:first-child {
    font-weight: 700;
  }
  .amount {
    font-size: clamp(3rem, 15vw, 4.5rem);
    font-weight: 800;
    font-variant-numeric: tabular-nums;
    line-height: 1;
    letter-spacing: -0.06em;
  }
  .stamp {
    padding: 0.25rem 0.75rem;
    border: 4px solid var(--mint-ink);
    border-radius: 0.5rem;
    color: var(--mint-ink);
    font: 800 1.625rem/1.1 var(--mono);
    text-transform: uppercase;
    rotate: -9deg;
    animation: stamp 320ms 260ms cubic-bezier(0.2, 1.4, 0.4, 1) backwards;
  }
  @keyframes stamp {
    from {
      opacity: 0;
      scale: 2.2;
    }
  }

  dl {
    display: grid;
    gap: 0.5rem;
    margin-top: 1rem;
    padding-top: 1rem;
    border-top: 2px dashed var(--line);
  }
  dl div {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 1rem;
  }
  dd {
    flex: none;
    font: 600 1rem/1.35 var(--mono);
    font-variant-numeric: tabular-nums;
  }
  .total dt,
  .total dd {
    font-weight: 800;
  }

  .pay {
    display: grid;
    gap: 0.875rem;
  }
  .pay p {
    color: var(--ink-2);
    font-size: 1rem;
    text-align: center;
  }
</style>
