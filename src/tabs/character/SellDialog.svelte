<script lang="ts" module>
  import type { ArmorPiece, Item, Weapon } from '../../lib/model/types';

  /** What's being sold: gear from Equipment, or a weapon or armor piece. */
  export type SaleTarget = { kind: 'item'; item: Item } | { kind: 'weapon'; piece: Weapon } | { kind: 'armor'; piece: ArmorPiece };
</script>

<script lang="ts">
  import { contentsOf, gearSaleValue, saleTotal, sellGear, sellItem } from '../../lib/rules/selling';
  import { app } from '../../lib/state.svelte';
  import Modal from '../../lib/ui/Modal.svelte';
  import InfoTips from '../../lib/ui/InfoTips.svelte';
  import NumInput from '../../lib/ui/NumInput.svelte';
  import { gp } from '../../lib/ui/format';

  // Sell from Equipment: how many (for a stack) and whether a container's contents go
  // too. The gp lands in carried coins; the toast offers Undo.
  interface Props {
    target: SaleTarget | null;
  }
  let { target = $bindable() }: Props = $props();

  let count = $state(1);
  let withContents = $state(false);
  let open = $state(false);

  const c = $derived(app.char);
  const thing = $derived(target ? (target.kind === 'item' ? target.item : target.piece) : null);
  const quantity = $derived(thing?.quantity ?? 0);

  $effect(() => {
    if (!thing) return;
    count = thing.quantity;
    withContents = false;
    open = true;
  });
  $effect(() => {
    if (!open) target = null;
  });

  const item = $derived(target?.kind === 'item' ? target.item : null);
  const contents = $derived(item ? contentsOf(c.items, item.id) : []);
  const total = $derived.by(() => {
    if (!target) return 0;
    return target.kind === 'item' ? saleTotal(c.items, target.item, { count, withContents }) : gearSaleValue(target.piece, target.kind, count);
  });
  const name = $derived(thing?.name.trim() || (target?.kind === 'weapon' ? 'this weapon' : target?.kind === 'armor' ? 'this armor' : 'this item'));
  const partial = $derived(count < quantity);
  const isWand = $derived(!!item && item.consumable === 'charges' && /^wand\b/i.test(item.name.trim()));

  function sell() {
    if (!target || count <= 0) return;
    const charId = c.id;
    // Linked macros and special abilities leave with an item, so Undo puts them back too.
    const before = $state.snapshot({ items: c.items, weapons: c.weapons, armor: c.armor, macros: c.macros, specialAbilities: c.specialAbilities, coins: c.currency.carried });
    const sold = quantity > 1 ? `${count}× ${name}` : name;
    const earned = target.kind === 'item' ? sellItem(c, target.item, { count, withContents }) : sellGear(c, target.piece, target.kind, count);
    open = false;
    app.notify(`Sold ${sold} for ${gp(earned)}.`, {
      label: 'Undo',
      run: () => {
        if (app.char.id !== charId) return;
        Object.assign(app.char, { items: before.items, weapons: before.weapons, armor: before.armor, macros: before.macros, specialAbilities: before.specialAbilities });
        app.char.currency.carried = before.coins;
      },
    });
  }
</script>

<Modal bind:open title="Sell {name}" width="max-w-md">
  {#snippet info()}
    <p>Selling turns an item into gold, added to your carried coins; the toast offers Undo. Trade goods (gems, spices, ingots) sell for their full value, everything else for half. Weapons and armor count masterwork and enhancement, and a wand sells in proportion to its charges left.</p>
    <InfoTips
      tips={[
        ['How many', 'Appears for a stack. Sell some of them or all of them; the price follows the number.'],
        ['Sell its contents too', 'Appears for a container. Ticked, everything inside is sold with it; unticked, the contents stay in your gear. It is greyed out and locked when you sell only part of a stack, because contents go only with the whole container.'],
        ['Sale total','The total gold you receive for this sale.'],
      ]}
    />
  {/snippet}
  {#if thing}
    <div class="flex flex-col gap-3 p-3 text-sm">
      <p class="opacity-80">
        {#if item?.tradeGood}Trade goods sell for their full value.{:else}Items sell for half their value{isWand ? ', a wand in proportion to its charges left' : target?.kind !== 'item' ? ', masterwork and enhancement included' : ''}.{/if}
        The gold goes into your carried coins.
      </p>
      {#if quantity > 1}
        <label class="flex items-center gap-2">
          <span class="field-label">How many</span>
          <NumInput class="w-16" bind:value={() => count, (v) => (count = Math.max(1, Math.min(quantity, v)))} aria-label="How many to sell" />
          <span class="opacity-70">of {quantity}</span>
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
