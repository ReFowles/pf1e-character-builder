<script lang="ts">
  import { make } from '../../lib/model/defaults';
  import { parseGp } from '../../lib/model/migrate';
  import { COIN_KINDS, MAGIC_SLOTS, type Item, type MagicSlot } from '../../lib/model/types';
  import { effectLabel, presetEffects } from '../../lib/rules/itemEffects';
  import { uid } from '../../lib/model/id';
  import { moveItem } from '../../lib/arrays';
  import { sortable } from '../../lib/ui/sortable';
  import { round2 } from '../../lib/rules/math';
  import { plainPrice } from '../../lib/rules/gear';
  import { auraText, carriedItems, unitValue, unitWeight, wornItems } from '../../lib/rules/items';
  import { addItemAbility, discardItem, itemAbilities } from '../../lib/rules/itemMacros';
  import { app } from '../../lib/state.svelte';
  import Section from '../../lib/ui/Section.svelte';
  import InfoTips from '../../lib/ui/InfoTips.svelte';
  import NumInput from '../../lib/ui/NumInput.svelte';
  import DbPicker from '../../lib/ui/DbPicker.svelte';
  import EditMode from '../../lib/ui/EditMode.svelte';
  import EditHint from '../../lib/ui/EditHint.svelte';
  import { gp, lb } from '../../lib/ui/format';
  import Select from '../../lib/ui/Select.svelte';
  import RowMenu from '../../lib/ui/RowMenu.svelte';
  import Coins from '@lucide/svelte/icons/coins';
  import Settings from '@lucide/svelte/icons/settings';
  import Subsection from '../../lib/ui/Subsection.svelte';
  import ItemSettingsDialog, { type SettingsTarget } from './ItemSettingsDialog.svelte';
  import SellDialog, { type SaleTarget } from './SellDialog.svelte';
  import { goToSection } from '../../lib/ui/goToSection';
  import type { ArmorPiece, Weapon } from '../../lib/model/types';
  import { CONSUMABLE_CHARGES, CONSUMABLE_MAX_LEVEL, consumableKindOf, consumableName, consumablePrice, consumableSpec, isAlchemicalGear, type ConsumableKind } from '../../lib/rules/consumables';

  const c = $derived(app.char);
  const d = $derived(app.d);
  /** The item in the Sell dialog. */
  let selling = $state<SaleTarget | null>(null);
  /** The item, weapon or armor piece in the settings dialog. */
  let settings = $state<SettingsTarget | null>(null);
  type GearRow = ({ kind: 'weapon'; piece: Weapon; section: 'offense' } | { kind: 'armor'; piece: ArmorPiece; section: 'defense' }) & { value: number; weight: number };
  /** Weapons and armor, listed read-only under the gear. Unarmed strikes aren't gear. */
  const gear = $derived<GearRow[]>([
    ...c.weapons.filter((w) => !w.unarmed).map((w) => ({ kind: 'weapon' as const, piece: w, section: 'offense' as const, value: d.weapons[w.id]?.value ?? w.price, weight: d.weapons[w.id]?.weight ?? w.weight })),
    ...c.armor.map((a) => ({ kind: 'armor' as const, piece: a, section: 'defense' as const, value: d.armor[a.id]?.value ?? a.price, weight: d.armor[a.id]?.weight ?? a.weight })),
  ]);
  const gearMenu = (g: GearRow) => [
    { label: 'Sell…', title: 'Sell for half its full value; the gold goes into carried coins', run: () => (selling = g.kind === 'weapon' ? { kind: 'weapon', piece: g.piece } : { kind: 'armor', piece: g.piece }) },
    {
      label: g.piece.notCarried ? 'Pick up' : 'Drop',
      title: 'Away weapons and armor don’t count toward carried weight; dropped armor comes off',
      run: () => {
        g.piece.notCarried = !g.piece.notCarried;
        if (g.kind === 'armor' && g.piece.notCarried) g.piece.equipped = false;
      },
    },
    { label: g.piece.hidden ? 'Show on the sheet' : 'Hide from the sheet', title: 'Hidden pieces stay owned but are left off Offense / Defense outside edit mode (and print)', run: () => (g.piece.hidden = !g.piece.hidden) },
    { label: `Edit in ${g.section === 'offense' ? 'Offense' : 'Defense'}`, run: () => goToSection(g.section) },
  ];
  const rowMenu = (it: Item) => [
    { label: 'Sell…', title: 'Sell for half its value (trade goods: full value); the gold goes into carried coins', run: () => (selling = { kind: 'item', item: it }) },
    { label: it.notCarried ? 'Pick up' : 'Drop', title: 'Away gear (at camp, on a mount) doesn’t count toward carried weight', run: () => (it.notCarried = !it.notCarried) },
  ];

  // The database picker finds gear, or builds potions, scrolls and wands from the spell list.
  let pickerMode = $state<'gear' | ConsumableKind>('gear');
  let spellLevel = $state<number | null>(null);
  const LOADS = ['light', 'medium', 'heavy'] as const;
  /** Items whose charges show on their own row outside edit mode: wands and staves, not every item. */
  const showsCharges = (it: Item) => it.consumable === 'charges' || it.charges > 0;

  const parentOf = (it: Item) => (it.containerId && c.items.some((x) => x.id === it.containerId) ? it.containerId : null);

  /** Items in tree order (containers followed by their contents) with depth. */
  const tree = $derived.by(() => {
    const children = new Map<string | null, Item[]>();
    for (const it of c.items) children.set(parentOf(it), [...(children.get(parentOf(it)) ?? []), it]);
    const out: { item: Item; depth: number }[] = [];
    const seen = new Set<string>();
    const walk = (parent: string | null, depth: number) => {
      for (const it of children.get(parent) ?? []) {
        if (seen.has(it.id)) continue;
        seen.add(it.id);
        out.push({ item: it, depth });
        walk(it.id, depth + 1);
      }
    };
    walk(null, 0);
    // Anything caught in a containment cycle still gets shown.
    for (const it of c.items) if (!seen.has(it.id)) out.push({ item: it, depth: 0 });
    return out;
  });

  /** Gear rows: everything but ammunition, which is listed with the weapons. */
  const gearTree = $derived(tree.filter((x) => !x.item.ammo));
  const ammoItems = $derived(c.items.filter((it) => it.ammo));

  const counted = $derived(new Set(carriedItems(c.items).map((i) => i.id)));
  const worn = $derived(new Set(wornItems(c.items).map((i) => i.id)));

  function descendants(id: string): Set<string> {
    const out = new Set<string>([id]);
    let grew = true;
    while (grew) {
      grew = false;
      for (const it of c.items)
        if (it.containerId && out.has(it.containerId) && !out.has(it.id)) {
          out.add(it.id);
          grew = true;
        }
    }
    return out;
  }

  function contentsWeight(id: string) {
    const inside = descendants(id);
    inside.delete(id);
    return c.items.filter((i) => inside.has(i.id)).reduce((s, i) => s + unitWeight(i) * i.quantity, 0);
  }

  function addItem(containerId: string | null = null) {
    c.items.push({ ...make.item(), containerId });
  }

  function remove(it: Item) {
    // What leaves with it: abilities and macros linked to the item.
    const linked = [...itemAbilities(c, it).map((a) => a.name), ...c.macros.filter((m) => m.origin?.kind === 'item' && m.origin.ref === it.id).map((m) => `${m.name} macro`)];
    if (linked.length && !confirm(`Remove ${it.name || 'this item'}? It also takes ${linked.join(', ')} off the sheet.`)) return;
    discardItem(c, it);
  }
  /** Whether an item's switched effects are on (its linked macro is active). */
  const switchedOn = (it: Item) => c.macros.some((m) => m.origin?.kind === 'item' && m.origin.ref === it.id && m.active);

  /** Swap with the previous/next item in the same container. */
  function move(it: Item, dir: -1 | 1) {
    const siblings = c.items.filter((x) => parentOf(x) === parentOf(it));
    const other = siblings[siblings.indexOf(it) + dir];
    if (!other) return;
    const a = c.items.indexOf(it);
    const b = c.items.indexOf(other);
    [c.items[a], c.items[b]] = [c.items[b], c.items[a]];
  }
  /** Drag: move the dragged item to where the one under the pointer sits, among items in the same container. Returns its new place in the list. */
  function drag(from: number, to: number): number | void {
    const a = gearTree[from]?.item;
    const b = gearTree[to]?.item;
    if (!a || !b || a === b || parentOf(a) !== parentOf(b)) return from;
    moveItem(c.items, c.items.indexOf(a), c.items.indexOf(b));
    // Containers carry their contents, so the list position isn't simply `to`.
    return gearTree.findIndex((x) => x.item === a);
  }
  const isEdge = (it: Item, dir: -1 | 1) => {
    const siblings = c.items.filter((x) => parentOf(x) === parentOf(it));
    return !siblings[siblings.indexOf(it) + dir];
  };

  const toSlot = (s: string): MagicSlot | '' => {
    const slot = s === 'wrists' ? 'wrist' : s;
    return (MAGIC_SLOTS as readonly string[]).includes(slot) ? (slot as MagicSlot) : '';
  };

  const TIPS = [
    ['Hardness and HP (Edit)', 'Hardness and hit points of the item. Leave them blank to use the default for its type, material and enhancement; the HP box on the left is hit points left. A damaged item shows "hp left/max" and is broken at half its hit points.'],
    ['Eqp', 'Equipped: tick it for gear you wear or wield. If the item has a slot, its name is shown with the slot in brackets, and it is listed under Magic Items. On weapon and armor rows, a ✓ means worn.'],
    ['Wt ea.', 'Weight of one (edit mode).'],
    ['Wt / Total', 'Quantity × weight, plus the weight of anything inside it.'],
    ['gp ea.', 'Value of one, in gp. For weapons and armor it is the full value, with masterwork and enhancement included.'],
    ['Ch.', 'Charges left, shown beside the name of an item that has charges (wands, staves).'],
    ['+N under a container', 'The weight of its contents.'],
    ['Effect chips', 'The bonuses an item gives. They apply while the item is equipped and on you; if it is not, they are dimmed and "Effects not applied: equip it (and keep it on you) to apply". A dashed chip is a switched effect, turned on and off in Macros.'],
    ['⠿ handle', 'Drag to reorder within its container.'],
    ['＋ (containers)', 'Add an item inside the container.'],
    ['Coins button', 'Sell the item.'],
    ['Gear button', 'Opens the item\'s settings: its container, away, trade good, how it is used up, and for magic items the aura, slot and effects. On weapons and armor: enhancement, material, quantity and away.'],
    ['⋯ menu', 'Sell, drop or pick up; for weapons and armor also hide from the sheet.'],
    ['Weapon/armor name', 'Click it to edit that weapon or armor in Offense or Defense.'],
    ['hidden', 'The row is left off the sheet outside edit mode.'],
    ['∅wt', 'Weightless (bank, bag of holding).'],
    ['Weight (totals)', 'What you carry.'],
    ['Value (totals)', 'Everything you own, carried or not.'],
  ] as const;
</script>

<!-- Weapons, armor and ammunition in one group, two to a row on wide screens. Weapons and armor are edited in Offense and Defense (or from the gear button); ammunition is edited here. -->
{#snippet arms(editing: boolean)}
  {#if gear.length || ammoItems.length}
    <Subsection name="arms" title="Weapons & armor" class="print:hidden">
      <ul class="grid gap-x-6 text-sm @3xl:grid-cols-2" aria-label="Weapons, armor and ammunition">
        {#each gear as g (g.piece.id)}
          {@const p = g.piece}
          <li class={['arms-row', { 'opacity-50': p.notCarried }]}>
            <span class="w-4 shrink-0 text-center" title={g.kind === 'armor' && g.piece.equipped && !p.notCarried ? 'Worn' : undefined}>{g.kind === 'armor' && g.piece.equipped && !p.notCarried ? '✓' : ''}</span>
            <span class="w-9 shrink-0 text-center tabular-nums" title="Quantity">{p.quantity}</span>
            <button type="button" class="min-w-16 flex-1 truncate text-left underline decoration-ink/30 underline-offset-2 hover:decoration-ink" title="Edit in {g.section === 'offense' ? 'Offense' : 'Defense'}" onclick={() => goToSection(g.section)}>{p.name || (g.kind === 'weapon' ? 'Weapon' : 'Armor')}</button>
            <span class="flex shrink-0 flex-wrap items-center gap-1 text-xs">
              <span class="opacity-70">{g.kind === 'weapon' ? 'Weapon' : g.piece.kind === 'shield' ? 'Shield' : 'Armor'}</span>
              {#if p.enhancement}<span class="chip py-0 text-[0.6rem]">+{p.enhancement}</span>{:else if p.masterwork}<span class="chip py-0 text-[0.6rem] uppercase">mwk</span>{/if}
              {#if p.material}<span class="chip py-0 text-[0.6rem]">{p.material.replace('-', ' ')}</span>{/if}
              {#if p.notCarried}<span class="chip py-0 text-[0.6rem] uppercase">away</span>{/if}
              {#if p.hidden}<span class="chip py-0 text-[0.6rem] uppercase" title="Left off the sheet outside edit mode">hidden</span>{/if}
            </span>
            <span class="w-12 shrink-0 text-right text-xs tabular-nums max-sm:hidden" title="Quantity × weight">{round2(g.weight * p.quantity)} lb</span>
            <span class="w-16 shrink-0 text-right tabular-nums" title="Full value of one: masterwork, enhancement and material included">{g.value.toLocaleString()} gp</span>
            <span class="flex w-12 shrink-0 items-center justify-end">
              <button type="button" class="icon-btn" title="Settings: enhancement, material, special abilities, quantity, away" aria-label="Settings for {p.name || g.kind}" onclick={() => (settings = g.kind === 'weapon' ? { kind: 'weapon', piece: g.piece } : { kind: 'armor', piece: g.piece })}><Settings size={14} /></button>
              <RowMenu label={p.name || g.kind} items={gearMenu(g)} />
            </span>
          </li>
        {/each}
        {#each ammoItems as it (it.id)}
          <li class={['arms-row', { 'opacity-50': !counted.has(it.id) }]}>
            <span class="w-4 shrink-0"></span>
            <NumInput class="w-9 shrink-0" bind:value={it.quantity} aria-label="{it.name || 'Ammunition'} quantity" title="Pieces left" />
            <input class="min-w-16 flex-1" bind:value={it.name} placeholder="arrows" aria-label="Ammunition name" />
            <span class="flex shrink-0 flex-wrap items-center gap-1 text-xs">
              <span class="opacity-70">Ammo</span>
              {#if it.ammo?.enhancement}<span class="chip py-0 text-[0.6rem]">+{it.ammo.enhancement}</span>{:else if it.ammo?.masterwork}<span class="chip py-0 text-[0.6rem] uppercase">mwk</span>{/if}
              {#if it.ammo?.material}<span class="chip py-0 text-[0.6rem]">{it.ammo.material.replace('-', ' ')}</span>{/if}
              {#each it.ammo?.specials ?? [] as sp (sp.id)}{#if sp.name.trim()}<span class="chip py-0 text-[0.6rem]">{sp.name.toLowerCase()}</span>{/if}{/each}
              {#if it.notCarried}<span class="chip py-0 text-[0.6rem] uppercase">away</span>{/if}
            </span>
            <span class="w-12 shrink-0 text-right text-xs tabular-nums max-sm:hidden" title="Quantity × weight">{round2(unitWeight(it) * it.quantity)} lb</span>
            <span class="w-16 shrink-0"><NumInput bind:value={() => unitValue(it), (v) => (it.price = it.ammo ? plainPrice(v, { ...it.ammo, price: it.price, weight: it.weight }, 'ammo') : v)} aria-label="{it.name || 'Ammunition'} value each in gp" title="Full value of one piece: masterwork, enhancement, special abilities and material included" /></span>
            <span class="flex w-12 shrink-0 items-center justify-end">
              <button type="button" class="icon-btn" title="Settings: enhancement, material, special abilities, weight, away" aria-label="Settings for {it.name || 'ammunition'}" onclick={() => (settings = { kind: 'item', item: it })}><Settings size={14} /></button>
              {#if editing}
                <button type="button" class="icon-btn text-accent" aria-label="Remove {it.name || 'ammunition'}" onclick={() => remove(it)}>✕</button>
              {:else}
                <RowMenu label={it.name || 'ammunition'} items={rowMenu(it)} />
              {/if}
            </span>
          </li>
        {/each}
      </ul>
      {#if editing}
        <button type="button" class="add-btn self-start" title="Arrows, bolts, bullets: link them to a weapon in Offense" onclick={() => c.items.push(make.ammoItem())}>+ Ammunition</button>
      {/if}
    </Subsection>
  {/if}
{/snippet}

<Section id="equipment" editable>
  {#snippet info()}
    <p>Carried weight counts weapons, armor, gear and coins. Items in a weightless container (bag of holding) or marked away (on a mount, at home) don't count, nor do their contents.</p>
    <p>Value counts everything you own, carried or not, including stashed coins (1 pp = 10 gp, 1 sp = 0.1 gp, 1 cp = 0.01 gp).</p>
    <p>Weapons, armor and ammunition are listed first so everything you own is in one place. Edit weapons and armor in Offense and Defense (click a name) or with the gear button; ammunition is edited here, and weapons in Offense link to it. The ⋯ menu sells, drops or hides them. Gear sells for half its value (trade goods for full value) into your carried coins, with Undo on the toast.</p>
    <p>In Edit, the search can build potions, scrolls and wands from any spell at the standard price (level × caster level × 50, 25 or 750 gp; wands start with 50 charges, tracked in Ch.). Potions, scrolls, wands and alchemical gear are marked "Used up" and listed under Abilities & Consumables on the Core tab, where Use spends one. Tick Eqp for worn or wielded gear; equipped items with a slot (set with the gear button) are listed under Magic Items. Each heading (Weapons & armor, Gear, Currency, Carried weight & value) collapses. Load: {d.load} (light up to {d.capacity.light} lb, medium up to {d.capacity.medium} lb, heavy up to {d.capacity.heavy} lb).</p>
    <InfoTips tips={TIPS} />
  {/snippet}
  <div class="grid grid-cols-3 gap-1 text-center text-sm sm:grid-cols-6">
    <!-- The box for the load being carried is highlighted (overloaded marks Heavy). -->
    {#each LOADS as l (l)}
      {@const current = d.load === l || (l === 'heavy' && d.load === 'overloaded')}
      <div class={['stat', { 'border-accent bg-accent/10 print:bg-transparent': current }]} aria-current={current || undefined} title={current ? `Current load: ${d.load}` : undefined}>
        <div class="font-bold">{d.capacity[l]}</div>
        <div class={['field-label', { 'text-accent opacity-100': current }]}>{#if current}<span aria-hidden="true">✓ </span>{/if}{l} load</div>
      </div>
    {/each}
    <div class="stat"><div class="font-bold">{d.capacity.liftOverHead}</div><div class="field-label">Over head</div></div>
    <div class="stat"><div class="font-bold">{d.capacity.liftOffGround}</div><div class="field-label">Off ground</div></div>
    <div class="stat"><div class="font-bold">{d.capacity.pushDrag}</div><div class="field-label">Push/drag</div></div>
  </div>

  <EditMode>
    {#snippet children(editing)}
      {@render arms(editing)}

      <Subsection name="gear" title="Gear" bodyClass="flex flex-col gap-2">
      <table class="dyn-table equip-table print:hidden">
        <thead>
          <tr>
            <th class="text-center" title="Equipped (worn or wielded)">Eqp</th>
            <th class="text-center">Qty</th>
            <th>Item</th>
            {#if editing}<th class="text-center" title="Weight of one">Wt ea.</th>{/if}
            <th class="text-center" title="Quantity × weight, plus contents">{editing ? 'Total' : 'Wt'}</th>
            <th class="text-center" title="Value of one, in gp">gp ea.</th>
            <th>Notes</th>
            <th><span class="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody use:sortable={{ onmove: drag }}>
          {#each gearTree as { item: it, depth }, ti (it.id)}
            <tr class={[{ 'opacity-50': !counted.has(it.id) }]} data-sort-index={editing ? ti : undefined}>
              <td data-label="Eqp" class="cell-fit w-8 text-center align-middle">
                <input type="checkbox" bind:checked={it.equipped} aria-label="{it.name || 'Item'} equipped" title="Equipped{it.slot ? ` (${it.slot})` : ''}" />
              </td>
              <td data-label="Qty" class="cell-fit w-12 align-middle"><NumInput bind:value={it.quantity} aria-label="Quantity" /></td>
              <td data-label="Item" style:padding-left="{depth * 1.1 + 0.15}rem" class="min-w-36 align-middle">
                <div class="flex items-center gap-1">
                  {#if depth}<span class="opacity-40">└</span>{/if}
                  <input class="w-full" class:font-semibold={it.isContainer} bind:value={it.name} aria-label="Item name" />
                  {#if showsCharges(it)}
                    <label class="inline-flex shrink-0 items-center gap-1" title="Charges left">
                      <span class="field-label">Ch.</span>
                      <NumInput class="w-11" bind:value={it.charges} aria-label="{it.name || 'Item'} charges" />
                    </label>
                  {/if}
                </div>
              </td>
              {#if editing}<td data-label="Wt ea." class="cell-fit w-12 align-middle"><NumInput bind:value={it.weight} aria-label="Weight each" /></td>{/if}
              <td data-label={editing ? 'Total' : 'Wt'} class="cell-fit w-14 text-center align-middle text-xs whitespace-nowrap tabular-nums">
                {round2(unitWeight(it) * it.quantity)}
                {#if it.isContainer}<div class="opacity-60" title="Contents">+{round2(contentsWeight(it.id))}</div>{/if}
              </td>
              <td data-label="gp ea." class="cell-fit w-16 align-middle"><NumInput bind:value={() => unitValue(it), (v) => (it.price = it.ammo ? plainPrice(v, { ...it.ammo, price: it.price, weight: it.weight }, 'ammo') : v)} aria-label="Value each in gp" title={it.ammo ? 'Full value of one piece: masterwork, enhancement, special abilities and material included' : undefined} /></td>
              <td data-label="Notes" class="align-middle">
                {#if it.magic && it.effects.length}
                  <!-- What the item gives while worn, inside the notes box; dimmed while it isn't. -->
                  <div class="flex min-h-7 flex-wrap items-center gap-1 rounded-sm border border-rule/50 bg-field px-1" title={worn.has(it.id) ? 'Effects apply while equipped' : 'Effects not applied: equip it (and keep it on you) to apply'}>
                    {#each it.effects as e (e.id)}<span class={['chip py-0 text-xs tabular-nums', { 'opacity-50': !worn.has(it.id) || e.suppressed || (e.activated && !switchedOn(it)), 'border-dashed': e.activated, 'line-through': e.suppressed }]} title={e.suppressed ? 'Suppressed: gives nothing until it is un-suppressed in the item settings' : e.activated ? 'Switched on and off in Macros' : undefined}>{effectLabel(e)}</span>{/each}
                    <input class="h-6 min-w-16 flex-1 border-0 bg-transparent px-0.5 focus:ring-0" bind:value={it.notes} aria-label="Notes" />
                  </div>
                {:else}
                  <input class="w-full" bind:value={it.notes} aria-label="Notes" />
                {/if}
              </td>
              <!-- Every button sits here, outside the field columns: in Edit the handle, arrows, add inside, settings, sell and remove. -->
              <td class="row-actions align-middle whitespace-nowrap">
                <div class="flex items-center">
                  {#if editing}
                    <span class="icon-btn cursor-grab touch-none select-none" data-sort-handle title="Drag to reorder within its container" aria-hidden="true">⠿</span>
                    <button type="button" class="icon-btn" aria-label="Move {it.name} up" disabled={isEdge(it, -1)} onclick={() => move(it, -1)}>↑</button>
                    <button type="button" class="icon-btn" aria-label="Move {it.name} down" disabled={isEdge(it, 1)} onclick={() => move(it, 1)}>↓</button>
                    {#if it.isContainer}<button type="button" class="icon-btn" title="Add item inside" aria-label="Add item inside {it.name}" onclick={() => addItem(it.id)}>＋</button>{/if}
                  {/if}
                  <button type="button" class="icon-btn" title="Item settings: container, away, used up, magic, effects" aria-label="Settings for {it.name || 'item'}" onclick={() => (settings = { kind: 'item', item: it })}><Settings size={14} /></button>
                  {#if editing}
                    <button type="button" class="icon-btn" title="Sell…" aria-label="Sell {it.name}" onclick={() => (selling = { kind: 'item', item: it })}><Coins size={14} /></button>
                    <button type="button" class="icon-btn text-accent" aria-label="Remove {it.name}" onclick={() => remove(it)}>✕</button>
                  {:else}
                    <RowMenu label={it.name || 'item'} items={rowMenu(it)} />
                  {/if}
                </div>
              </td>
            </tr>
          {:else}
            <tr><td colspan="8" class="py-2 text-center text-sm italic opacity-60">No gear yet.<EditHint /></td></tr>
          {/each}
        </tbody>
      </table>

      <!-- On paper: two columns of gear, plus room to write more. -->
      <ul class="hidden columns-2 gap-4 text-sm print:block">
        {#each tree as { item: it, depth } (it.id)}
          <li class="flex break-inside-avoid justify-between border-b border-ink/15 last:border-b-0 py-0.5" style:padding-left="{depth}rem" class:opacity-60={!counted.has(it.id)}>
            <span>{it.equipped ? '✓ ' : ''}{it.quantity !== 1 ? `${it.quantity}× ` : ''}{it.name}{it.charges ? ` (${it.charges} ch.)` : ''}</span>
            <span class="tabular-nums">{round2(unitWeight(it) * it.quantity)} lb</span>
          </li>
        {/each}
        {#each { length: 4 }, i (i)}<li class="h-5 break-inside-avoid border-b border-ink/25"></li>{/each}
      </ul>

      {#if editing}
        <div class="flex flex-wrap items-start gap-2 print:hidden">
          <button type="button" class="add-btn" onclick={() => addItem()}>+ Item</button>
          <Select
            class="w-40 text-sm"
            bind:value={pickerMode}
            options={[
              { value: 'gear' as const, label: 'Gear & magic items' },
              { value: 'potion' as const, label: 'Potions (by spell)' },
              { value: 'scroll' as const, label: 'Scrolls (by spell)' },
              { value: 'wand' as const, label: 'Wands (by spell)' },
            ]}
            aria-label="What to search for"
          />
          {#if pickerMode === 'gear'}
            <DbPicker
              kind="items"
              label="Find gear or magic item"
              filter={(it) => (!it.weapon || isAlchemicalGear(it.name) || it.category === 'ammo') && !it.armor}
              onpick={(it) => {
                const slot = it.category === 'magic' ? toSlot(it.slot) || 'slotless' : '';
                // Known permanent items (belts, headbands, cloaks of resistance…) come with their bonus filled in.
                const effects = presetEffects(it.name).map((e) => ({ id: uid(), ...e }));
                const magic = it.category === 'magic' || !!it.aura;
                const charges = it.charges ?? 0;
                c.items.push({ ...make.item(), name: it.name, weight: it.weight, price: parseGp(it.price), isContainer: it.category === 'container', magic, slot, equipped: !!slot, effects, consumable: charges ? 'charges' : consumableKindOf(it), charges, tradeGood: it.category === 'tradeGoods', ammo: it.category === 'ammo' ? make.ammo() : null, aura: { school: it.aura?.school ?? '', cl: it.aura?.cl ?? 0 } });
                // Powers used so often a day or week (bag of tricks, metamagic rods) become a linked special ability.
                if (it.uses) {
                  addItemAbility(c, c.items[c.items.length - 1], it.uses);
                  app.notify(`${it.name}: its uses are tracked under Abilities & Consumables.`);
                }
              }}
            >
              {#snippet detail(it)}{it.category}{it.slot ? ` · ${it.slot}` : ''}{it.aura ? ` · ${auraText(it.aura)}` : ''} · {it.weight} lb · {it.price}{/snippet}
            </DbPicker>
          {:else}
            {@const kind = pickerMode}
            <Select
              class="w-24 text-sm"
              bind:value={spellLevel}
              options={[{ value: null, label: 'Any level' }, ...Array.from({ length: CONSUMABLE_MAX_LEVEL[kind] + 1 }, (_, i) => ({ value: i, label: `Level ${i}` }))]}
              aria-label="Spell level"
            />
            <DbPicker
              kind="spells"
              label="Find {kind} spell"
              filter={(sp) => {
                const spec = consumableSpec(sp, kind);
                return !!spec && (spellLevel === null || spec.level === spellLevel);
              }}
              onpick={(sp) => {
                const spec = consumableSpec(sp, kind)!;
                c.items.push({
                  ...make.item(),
                  name: consumableName(kind, sp.name, spec),
                  price: consumablePrice(kind, spec.level, spec.casterLevel),
                  magic: true,
                  charges: CONSUMABLE_CHARGES[kind],
                  consumable: kind === 'wand' ? 'charges' : 'quantity',
                  aura: { school: sp.school, cl: spec.casterLevel },
                  notes: sp.summary,
                });
              }}
            >
              {#snippet detail(sp)}
                {@const spec = consumableSpec(sp, kind)}
                {#if spec}level {spec.level} · CL {spec.casterLevel} · {consumablePrice(kind, spec.level, spec.casterLevel).toLocaleString()} gp{kind === 'wand' ? ' · 50 charges' : ''}{/if}
              {/snippet}
            </DbPicker>
          {/if}
        </div>
      {/if}

      </Subsection>

      <div class="grid grid-cols-1 items-start gap-3 sm:grid-cols-2">
        <Subsection name="currency" title="Currency">
          <table class="w-full text-sm">
            <thead>
              <tr>
                <th>Where</th>
                {#each COIN_KINDS as coin (coin)}<th class="text-center">{coin}</th>{/each}
                {#if editing}<th title="Weightless (bank, bag of holding)" class="print:hidden">∅wt</th><th class="print:hidden"></th>{/if}
              </tr>
            </thead>
            <tbody>
              <tr>
                <td class="text-xs font-semibold">Carried</td>
                {#each COIN_KINDS as coin (coin)}<td><NumInput bind:value={c.currency.carried[coin]} aria-label="{coin} carried" /></td>{/each}
              </tr>
              {#each c.currency.locations as loc, i (loc.id)}
                <tr>
                  <td><input class="w-full text-xs" bind:value={loc.name} placeholder="Location" aria-label="Location" /></td>
                  {#each COIN_KINDS as coin (coin)}<td><NumInput bind:value={loc.coins[coin]} aria-label="{coin} at {loc.name}" /></td>{/each}
                  {#if editing}
                    <td class="text-center print:hidden"><input type="checkbox" bind:checked={loc.weightless} aria-label="Weightless" /></td>
                    <td class="print:hidden"><button type="button" class="icon-btn text-accent" aria-label="Remove location" onclick={() => c.currency.locations.splice(i, 1)}>✕</button></td>
                  {/if}
                </tr>
              {/each}
              <tr class="print-row hidden print:table-row"><td></td><td></td><td></td><td></td><td></td></tr>
            </tbody>
          </table>
          {#if editing}
            <button type="button" class="add-btn print:hidden" onclick={() => c.currency.locations.push(make.coinLocation())}>+ Stash / pouch</button>
          {/if}
        </Subsection>

        <Subsection name="weight" title="Carried weight & value" class="text-sm">
          <table class="w-full tabular-nums" aria-label="Carried weight and value">
            <thead>
              <tr><th></th><th class="text-right" title="What you carry">Weight</th><th class="text-right" title="Everything you own">Value</th></tr>
            </thead>
            <tbody>
              {#each [['Weapons', 'weapons'], ['Armor & shields', 'armor'], ['Gear', 'items'], ['Coins', 'coins']] as const as [label, key] (key)}
                <tr class="border-b border-ink/10 last:border-b-0">
                  <td>{label}</td>
                  <td class="text-right">{lb(d.weight[key])}</td>
                  <td class="text-right">{gp(d.wealth[key])}</td>
                </tr>
              {/each}
              <tr class="font-bold">
                <td>Total</td>
                <td class="text-right">{lb(d.weight.total)} <span class="font-normal capitalize" class:text-accent={d.load !== 'light'}>({d.load})</span></td>
                <td class="text-right" title="Everything owned, carried or not">{gp(d.wealth.total)}</td>
              </tr>
            </tbody>
          </table>
        </Subsection>
      </div>
    {/snippet}
  </EditMode>
  <SellDialog bind:target={selling} />
  <ItemSettingsDialog bind:target={settings} />
</Section>
