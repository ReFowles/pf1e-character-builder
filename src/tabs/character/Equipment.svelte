<script lang="ts">
  import { make } from '../../lib/model/defaults';
  import { parseGp } from '../../lib/model/migrate';
  import { BONUS_TYPES, COIN_KINDS, MAGIC_SLOTS, type Item, type MagicSlot } from '../../lib/model/types';
  import { effectLabel, presetEffects } from '../../lib/rules/itemEffects';
  import { BONUS_KEYS, KEY_LABELS } from '../../lib/rules/keys';
  import { uid } from '../../lib/model/id';
  import { moveItem } from '../../lib/arrays';
  import { sortable } from '../../lib/ui/sortable';
  import { round2 } from '../../lib/rules/math';
  import { AURA_SCHOOLS, auraStrength, auraText, carriedItems, wornItems } from '../../lib/rules/items';
  import { addItemAbility, discardItem, itemAbilities, syncItemMacro } from '../../lib/rules/itemMacros';
  import { app } from '../../lib/state.svelte';
  import Section from '../../lib/ui/Section.svelte';
  import InfoTips from '../../lib/ui/InfoTips.svelte';
  import NumInput from '../../lib/ui/NumInput.svelte';
  import DbPicker from '../../lib/ui/DbPicker.svelte';
  import EditMode from '../../lib/ui/EditMode.svelte';
  import EditHint from '../../lib/ui/EditHint.svelte';
  import { gp, lb } from '../../lib/ui/format';
  import Select, { opts } from '../../lib/ui/Select.svelte';
  import RowMenu from '../../lib/ui/RowMenu.svelte';
  import Coins from '@lucide/svelte/icons/coins';
  import SellDialog, { type SaleTarget } from './SellDialog.svelte';
  import { goToSection } from '../../lib/ui/goToSection';
  import type { ArmorPiece, Weapon } from '../../lib/model/types';
  import { CONSUMABLE_CHARGES, CONSUMABLE_MAX_LEVEL, consumableKindOf, consumableName, consumablePrice, consumableSpec, isAlchemicalGear, type ConsumableKind } from '../../lib/rules/consumables';

  const c = $derived(app.char);
  const d = $derived(app.d);
  /** The item in the Sell dialog. */
  let selling = $state<SaleTarget | null>(null);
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

  const counted = $derived(new Set(carriedItems(c.items).map((i) => i.id)));
  const worn = $derived(new Set(wornItems(c.items).map((i) => i.id)));
  const containers = $derived(c.items.filter((i) => i.isContainer));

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
    return c.items.filter((i) => inside.has(i.id)).reduce((s, i) => s + i.weight * i.quantity, 0);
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
    const a = tree[from]?.item;
    const b = tree[to]?.item;
    if (!a || !b || a === b || parentOf(a) !== parentOf(b)) return from;
    moveItem(c.items, c.items.indexOf(a), c.items.indexOf(b));
    // Containers carry their contents, so the list position isn't simply `to`.
    return tree.findIndex((x) => x.item === a);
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
    ['Container', 'The item can hold other items.'],
    ['Weightless', 'Its contents weigh nothing (bag of holding).'],
    ['Away', 'Not on the character (mount, camp, home); its weight does not count.'],
    ['Trade good', 'Gems, spices and ingots sell for their full value, not half.'],
    ['Grants …', 'The item grants a special ability, shown under Abilities & Consumables while the item is on you (worn, if it has a slot).'],
    ['+ Special ability', 'Adds a limited-use power of the item (bag of tricks, a ring\'s daily spell), tracked under Abilities & Consumables while the item is on you.'],
    ['Used up', 'The item is used up as it is used: listed under Abilities & Consumables with a Use button.'],
    ['Magic', 'A magic item: set its slot and effects.'],
    ['Ch. (edit)', 'Charges left (wands, staves).'],
    ['School', 'Aura school, as detect magic reads it.'],
    ['CL', 'Caster level; the aura\'s strength follows from it (faint, moderate, strong or overwhelming).'],
    ['Applies to', 'What an effect changes. Hover or tap shows the full name; a key shown in the accent color is unknown and does nothing.'],
    ['switched', 'Only while switched on (boots of speed): a macro for this item toggles the effect, instead of it always applying while worn. The macro appears in Macros; it only works while the item is worn and not used up.'],
    ['suppress', 'Keeps the effect on the item but stops it applying; its chip is struck through.'],
    ['+ Effect', 'Adds a bonus this item gives while equipped, applied through the usual stacking rules.'],
    ['Weapon/armor name', 'Click it to edit that weapon or armor in Offense or Defense.'],
    ['hidden', 'The row is left off the sheet outside edit mode.'],
    ['∅wt', 'Weightless (bank, bag of holding).'],
    ['Weight (totals)', 'What you carry.'],
    ['Value (totals)', 'Everything you own, carried or not.'],
  ] as const;
</script>

<Section id="equipment" editable>
  {#snippet info()}
    <p>Carried weight counts weapons, armor, gear and coins. Items in a weightless container (bag of holding) or marked away (on a mount, at home) don't count, nor do their contents.</p>
    <p>Value counts everything you own, carried or not, including stashed coins (1 pp = 10 gp, 1 sp = 0.1 gp, 1 cp = 0.01 gp).</p>
    <p>Weapons and armor are listed under your gear so everything you own is in one place; edit them in Offense and Defense (click a name). Their ⋯ menu sells, stashes or hides them. Gear sells for half its value (trade goods for full value) into your carried coins, with Undo on the toast.</p>
    <p>In Edit, the search can build potions, scrolls and wands from any spell at the standard price (level × caster level × 50, 25 or 750 gp; wands start with 50 charges, tracked in Ch.). Potions, scrolls, wands and alchemical gear are marked "Used up" and listed under Abilities & Consumables on the Core tab, where Use spends one. Tick Eqp for worn or wielded gear; equipped items with a slot (set in Edit) are listed under Magic Items. Load: {d.load} (light up to {d.capacity.light} lb, medium up to {d.capacity.medium} lb, heavy up to {d.capacity.heavy} lb).</p>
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
      <table class="dyn-table print:hidden">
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
          {#each tree as { item: it, depth }, ti (it.id)}
            <tr class={[{ 'opacity-50': !counted.has(it.id), 'has-detail': editing }]} data-sort-index={editing ? ti : undefined}>
              <td data-label="Eqp" class="w-8 text-center align-middle">
                <input type="checkbox" bind:checked={it.equipped} aria-label="{it.name || 'Item'} equipped" title="Equipped{it.slot ? ` (${it.slot})` : ''}" />
              </td>
              <td data-label="Qty" class="w-12 align-middle"><NumInput bind:value={it.quantity} aria-label="Quantity" /></td>
              <td data-label="Item" style:padding-left="{depth * 1.1 + 0.15}rem" class="min-w-36 align-middle">
                <div class="flex items-center gap-1">
                  {#if depth}<span class="opacity-40">└</span>{/if}
                  <input class="w-full" class:font-semibold={it.isContainer} bind:value={it.name} aria-label="Item name" />
                  {#if !editing && showsCharges(it)}
                    <label class="inline-flex shrink-0 items-center gap-1" title="Charges left">
                      <span class="field-label">Ch.</span>
                      <NumInput class="w-11" bind:value={it.charges} aria-label="{it.name || 'Item'} charges" />
                    </label>
                  {/if}
                </div>
              </td>
              {#if editing}<td data-label="Wt ea." class="w-12 align-middle"><NumInput bind:value={it.weight} aria-label="Weight each" /></td>{/if}
              <td data-label={editing ? 'Total' : 'Wt'} class="w-14 text-center align-middle text-xs whitespace-nowrap tabular-nums">
                {round2(it.weight * it.quantity)}
                {#if it.isContainer}<div class="opacity-60" title="Contents">+{round2(contentsWeight(it.id))}</div>{/if}
              </td>
              <td data-label="gp ea." class="w-16 align-middle"><NumInput bind:value={it.price} aria-label="Value each in gp" /></td>
              <td data-label="Notes" class="align-middle">
                {#if !editing && it.magic && it.effects.length}
                  <!-- What the item gives while worn, inside the notes box; dimmed while it isn't. -->
                  <div class="flex min-h-7 flex-wrap items-center gap-1 rounded-sm border border-rule/50 bg-field px-1" title={worn.has(it.id) ? 'Effects apply while equipped' : 'Effects not applied: equip it (and keep it on you) to apply'}>
                    {#each it.effects as e (e.id)}<span class={['chip py-0 text-xs tabular-nums', { 'opacity-50': !worn.has(it.id) || e.suppressed || (e.activated && !switchedOn(it)), 'border-dashed': e.activated, 'line-through': e.suppressed }]} title={e.suppressed ? 'Suppressed: gives nothing until it is un-suppressed in Edit' : e.activated ? 'Switched on and off in Macros' : undefined}>{effectLabel(e)}</span>{/each}
                    <input class="h-6 min-w-16 flex-1 border-0 bg-transparent px-0.5 focus:ring-0" bind:value={it.notes} aria-label="Notes" />
                  </div>
                {:else}
                  <input class="w-full" bind:value={it.notes} aria-label="Notes" />
                {/if}
              </td>
              {#if editing}
                <!-- Spans the item's two lines so the buttons sit outside the field columns, as on armor cards: handle, up, down / add, remove. -->
                <td class="row-actions align-top whitespace-nowrap" rowspan="2">
                  <div class="grid grid-cols-[repeat(3,auto)]">
                    <span class="icon-btn cursor-grab touch-none select-none" data-sort-handle title="Drag to reorder within its container" aria-hidden="true">⠿</span>
                    <button type="button" class="icon-btn" aria-label="Move {it.name} up" disabled={isEdge(it, -1)} onclick={() => move(it, -1)}>↑</button>
                    <button type="button" class="icon-btn" aria-label="Move {it.name} down" disabled={isEdge(it, 1)} onclick={() => move(it, 1)}>↓</button>
                    {#if it.isContainer}<button type="button" class="icon-btn" title="Add item inside" aria-label="Add item inside {it.name}" onclick={() => addItem(it.id)}>＋</button>{/if}
                    <button type="button" class="icon-btn" title="Sell…" aria-label="Sell {it.name}" onclick={() => (selling = { kind: 'item', item: it })}><Coins size={14} /></button>
                    <button type="button" class="icon-btn text-accent" aria-label="Remove {it.name}" onclick={() => remove(it)}>✕</button>
                  </div>
                </td>
              {:else}
                <td class="row-actions w-6 align-middle"><RowMenu label={it.name || 'item'} items={rowMenu(it)} /></td>
              {/if}
            </tr>
            {#if editing}
              <!-- Container, flags and (for magic items) slot and effects sit on their own indented line. -->
              <tr class="detail-row">
                <td colspan="7" class="pb-1" style:padding-left="{depth * 1.1 + 2.5}rem">
                  <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                    <label class="inline-flex items-center gap-1">
                      <span class="field-label">In</span>
                      <Select
                        class="h-6 w-28 text-xs"
                        bind:value={it.containerId}
                        options={[
                          { value: null, label: '—' },
                          ...containers.filter((k) => !descendants(it.id).has(k.id)).map((k) => ({ value: k.id, label: k.name || 'Container' })),
                        ]}
                        aria-label="Inside container"
                      />
                    </label>
                    <label class="inline-flex items-center gap-1" title="Is a container"><input type="checkbox" bind:checked={it.isContainer} />Container</label>
                    {#if it.isContainer}
                      <label class="inline-flex items-center gap-1" title="Contents weigh nothing (bag of holding)"><input type="checkbox" bind:checked={it.weightless} />Weightless</label>
                    {/if}
                    <label class="inline-flex items-center gap-1" title="Not on the character (mount, camp, home)"><input type="checkbox" bind:checked={it.notCarried} />Away</label>
                    <label class="inline-flex items-center gap-1" title="Trade goods (gems, spices, ingots) sell for their full value, not half"><input type="checkbox" bind:checked={it.tradeGood} />Trade good</label>
                    {#if itemAbilities(c, it).length}
                      <span class="opacity-70" title="Shown under Abilities & Consumables while the item is on you (worn, if it has a slot)">Grants {itemAbilities(c, it).map((a) => a.name).join(', ')}</span>
                    {:else}
                      <button type="button" class="underline opacity-70 hover:opacity-100" title="A limited-use power of this item (bag of tricks, a ring's daily spell): tracked under Abilities & Consumables while the item is on you" onclick={() => { addItemAbility(c, it); app.notify(`Added ${it.name || 'the item'}'s power to Abilities & Consumables: set its uses there.`); }}>+ Special ability</button>
                    {/if}
                    <label class="inline-flex items-center gap-1" title="Used up as it's used: listed under Abilities & Consumables with a Use button">
                      <span class="field-label">Used up</span>
                      <Select
                        class="h-6 w-28 text-xs"
                        bind:value={it.consumable}
                        options={[
                          { value: '' as const, label: '—' },
                          { value: 'quantity' as const, label: 'One at a time' },
                          { value: 'charges' as const, label: 'By charge' },
                        ]}
                        aria-label="Used up"
                      />
                    </label>
                    <label class="inline-flex items-center gap-1" title="A magic item: set its slot and effects"><input type="checkbox" bind:checked={it.magic} />Magic</label>
                    {#if it.magic || it.consumable === 'charges'}
                      <label class="inline-flex items-center gap-1" title="Charges left (wands, staves)">
                        <span class="field-label">Ch.</span>
                        <NumInput class="h-6 w-12" bind:value={it.charges} aria-label="{it.name || 'Item'} charges" />
                      </label>
                    {/if}
                    {#if it.magic}
                      <span class="inline-flex items-center gap-x-3">
                      <label class="inline-flex items-center gap-1" title="Aura school, as detect magic reads it">
                        <span class="field-label">Aura</span>
                        <input class="h-6 w-28 text-xs" list="aura-schools" bind:value={it.aura.school} placeholder="school" aria-label="Aura school" />
                      </label>
                      <label class="inline-flex items-center gap-1" title="Caster level; the aura's strength follows from it{auraText(it.aura) ? ` (${auraText(it.aura)})` : ''}">
                        <span class="field-label">CL</span>
                        <NumInput class="h-6 w-10" bind:value={it.aura.cl} aria-label="Caster level" />
                        {#if auraStrength(it.aura.cl)}<span class="opacity-70">{auraStrength(it.aura.cl)}</span>{/if}
                      </label>
                      </span>
                      <Select class="h-6 w-24 text-xs" bind:value={it.slot} options={[{ value: '' as const, label: 'No slot' }, ...opts(MAGIC_SLOTS)]} aria-label="Magic item slot" />
                      {#each it.effects as e, i (e.id)}
                        <div class="flex items-center gap-1">
                          <NumInput class="h-6 w-11" bind:value={e.value} signed aria-label="Effect value" />
                          <Select class="h-6 w-28 text-xs" bind:value={e.type} options={opts(BONUS_TYPES)} aria-label="Bonus type" />
                          <input class="h-6 w-32 text-xs" list="item-effect-keys" bind:value={e.key} aria-label="Applies to" title={KEY_LABELS[e.key] ?? 'Unknown key'} class:text-accent={!KEY_LABELS[e.key]} />
                          <label class="inline-flex items-center gap-0.5" title="Only while switched on (boots of speed): a macro for this item toggles it, instead of it always applying while worn">
                            <input
                              type="checkbox"
                              checked={!!e.activated}
                              onchange={(ev) => {
                                e.activated = ev.currentTarget.checked;
                                syncItemMacro(c, it);
                              }}
                              aria-label="Switched on and off"
                            />switched
                          </label>
                          <label class="inline-flex items-center gap-0.5" title="Suppressed: the effect stays on the item but gives nothing">
                            <input type="checkbox" checked={!!e.suppressed} onchange={(ev) => (e.suppressed = ev.currentTarget.checked)} aria-label="Suppress effect" />suppress
                          </label>
                          <button
                            type="button"
                            class="icon-btn size-5 text-accent"
                            aria-label="Remove effect"
                            onclick={() => {
                              it.effects.splice(i, 1);
                              syncItemMacro(c, it);
                            }}>✕</button
                          >
                        </div>
                      {/each}
                      <button type="button" class="underline opacity-70 hover:opacity-100" title="A bonus this item gives while equipped (applied through the usual stacking rules)" onclick={() => it.effects.push(make.itemEffect())}>+ Effect</button>
                    {/if}
                  </div>
                </td>
              </tr>
            {/if}
          {:else}
            <tr><td colspan="9" class="py-2 text-center text-sm italic opacity-60">No gear yet.<EditHint /></td></tr>
          {/each}
        </tbody>
        {#if gear.length}
          <!-- Weapons and armor are edited in Offense and Defense; here they're listed so everything owned is in one place. -->
          <tbody>
            <tr><td colspan="9" class="pt-2"><span class="subhead block border-0">Weapons & armor</span></td></tr>
            {#each gear as g (g.piece.id)}
              {@const p = g.piece}
              <tr class={[{ 'opacity-50': p.notCarried }]}>
                <td data-label="Eqp" class="w-8 text-center align-middle">{#if g.kind === 'armor' && (p as ArmorPiece).equipped && !p.notCarried}<span title="Worn">✓</span>{/if}</td>
                <td data-label="Qty" class="w-12 text-center align-middle tabular-nums">{p.quantity}</td>
                <td data-label="Item" class="min-w-36 align-middle">
                  <button type="button" class="w-full truncate px-1 text-left underline decoration-ink/30 underline-offset-2 hover:decoration-ink" title="Edit in {g.section === 'offense' ? 'Offense' : 'Defense'}" onclick={() => goToSection(g.section)}>{p.name || (g.kind === 'weapon' ? 'Weapon' : 'Armor')}</button>
                </td>
                {#if editing}<td data-label="Wt ea." class="w-12 text-center align-middle tabular-nums">{round2(g.weight)}</td>{/if}
                <td data-label={editing ? 'Total' : 'Wt'} class="w-14 text-center align-middle text-xs tabular-nums">{round2(g.weight * p.quantity)}</td>
                <td data-label="gp ea." class="w-16 text-center align-middle tabular-nums" title="Full value: masterwork and enhancement included">{g.value.toLocaleString()}</td>
                <td data-label="Notes" class="align-middle text-xs">
                  <span class="opacity-70">{g.kind === 'weapon' ? 'Weapon' : (p as ArmorPiece).kind === 'shield' ? 'Shield' : 'Armor'}</span>
                  {#if p.notCarried}<span class="chip ml-1 py-0 text-[0.6rem] uppercase">away</span>{/if}
                  {#if p.hidden}<span class="chip ml-1 py-0 text-[0.6rem] uppercase" title="Left off the sheet outside edit mode">hidden</span>{/if}
                </td>
                <td class="row-actions w-6 align-middle"><RowMenu label={p.name || g.kind} items={gearMenu(g)} /></td>
              </tr>
            {/each}
          </tbody>
        {/if}
      </table>

      <datalist id="aura-schools">
        {#each AURA_SCHOOLS as school (school)}<option value={school}></option>{/each}
      </datalist>
      <datalist id="item-effect-keys">
        {#each BONUS_KEYS as k (k.key)}<option value={k.key}>{k.label}</option>{/each}
      </datalist>

      <!-- On paper: two columns of gear, plus room to write more. -->
      <ul class="hidden columns-2 gap-4 text-sm print:block">
        {#each tree as { item: it, depth } (it.id)}
          <li class="flex break-inside-avoid justify-between border-b border-ink/15 last:border-b-0 py-0.5" style:padding-left="{depth}rem" class:opacity-60={!counted.has(it.id)}>
            <span>{it.equipped ? '✓ ' : ''}{it.quantity !== 1 ? `${it.quantity}× ` : ''}{it.name}{it.charges ? ` (${it.charges} ch.)` : ''}</span>
            <span class="tabular-nums">{round2(it.weight * it.quantity)} lb</span>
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
              filter={(it) => (!it.weapon || isAlchemicalGear(it.name)) && !it.armor}
              onpick={(it) => {
                const slot = it.category === 'magic' ? toSlot(it.slot) || 'slotless' : '';
                // Known permanent items (belts, headbands, cloaks of resistance…) come with their bonus filled in.
                const effects = presetEffects(it.name).map((e) => ({ id: uid(), ...e }));
                const magic = it.category === 'magic' || !!it.aura;
                const charges = it.charges ?? 0;
                c.items.push({ ...make.item(), name: it.name, weight: it.weight, price: parseGp(it.price), isContainer: it.category === 'container', magic, slot, equipped: !!slot, effects, consumable: charges ? 'charges' : consumableKindOf(it), charges, tradeGood: it.category === 'tradeGoods', aura: { school: it.aura?.school ?? '', cl: it.aura?.cl ?? 0 } });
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

      <div class="grid grid-cols-1 gap-3 border-t border-ink/20 pt-2 sm:grid-cols-2">
        <div class="flex flex-col gap-1">
          <div class="subhead">Currency</div>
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
        </div>

        <div class="flex flex-col gap-1 text-sm">
          <div class="subhead">Carried weight & value</div>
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
        </div>
      </div>
    {/snippet}
  </EditMode>
  <SellDialog bind:target={selling} />
</Section>
