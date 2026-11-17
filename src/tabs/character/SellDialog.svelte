<script lang="ts">
  import type { Item } from '../../lib/model/types';
  import { contentsOf, saleTotal, sellItem } from '../../lib/rules/selling';
  import { app } from '../../lib/state.svelte';
  import Modal from '../../lib/ui/Modal.svelte';
  import NumInput from '../../lib/ui/NumInput.svelte';
  import { gp } from '../../lib/ui/format';

  // Sell an item from Equipment: how many (for a stack) and whether a container's
  // contents go too. The gp lands in carried coins; the toast offers Undo.
  interface Props {
    item: Item | null;
  }
  let { item = $bindable() }: Props = $props();

  let count = $state(1);
  let withContents = $state(false);
  let open = $state(false);

  $effect(() => {
    if (!item) return;
    count = item.quantity;
    withContents = false;
    open = true;
  });
  $effect(() => {
    if (!open) item = null;
  });

  const c = $derived(app.char);
  const contents = $derived(item ? contentsOf(c.items, item.id) : []);
  const total = $derived(item ? saleTotal(c.items, item, { count, withContents }) : 0);
  const name = $derived(item?.name.trim() || 'this item');
  const partial = $derived(!!item && count < item.quantity);

  function sell() {
    if (!item || count <= 0) return;
    const charId = c.id;
    const before = $state.snapshot({ items: c.items, coins: c.currency.carried });
    const sold = item.quantity > 1 ? `${count}× ${name}` : name;
    const earned = sellItem(c, item, { count, withContents });
    open = false;
    app.notify(`Sold ${sold} for ${gp(earned)}.`, {
      label: 'Undo',
      run: () => {
        if (app.char.id !== charId) return;
        app.char.items = before.items;
        app.char.currency.carried = before.coins;
      },
    });
  }
</script>

<Modal bind:open title="Sell {name}" width="max-w-md">
  {#if item}
    <div class="flex flex-col gap-3 p-3 text-sm">
      <p class="opacity-80">
        {#if item.tradeGood}Trade goods sell for their full value.{:else}Items sell for half their value{item.consumable === 'charges' && /^wand\b/i.test(item.name.trim()) ? ', a wand in proportion to its charges left' : ''}.{/if}
        The gold goes into your carried coins.
      </p>
      {#if item.quantity > 1}
        <label class="flex items-center gap-2">
          <span class="field-label">How many</span>
          <NumInput class="w-16" bind:value={() => count, (v) => (count = Math.max(1, Math.min(item!.quantity, v)))} aria-label="How many to sell" />
          <span class="opacity-70">of {item.quantity}</span>
        </label>
      {/if}
      {#if contents.length}
        <label class={['flex items-center gap-2', { 'opacity-50': partial }]} title={partial ? 'Contents go only with the whole container' : undefined}>
          <input type="checkbox" bind:checked={withContents} disabled={partial} />
          Sell its contents too ({contents.length} item{contents.length === 1 ? '' : 's'}); otherwise they stay in your gear
        </label>
      {/if}
      <p class="text-base">You get <strong class="tabular-nums">{gp(total)}</strong>.</p>
    </div>
  {/if}
  {#snippet footer()}
    <div class="flex justify-end gap-2 p-2">
      <button type="button" class="btn" onclick={() => (open = false)}>Cancel</button>
      <button type="button" class="btn-primary" disabled={count <= 0} onclick={sell}>Sell</button>
    </div>
  {/snippet}
</Modal>
