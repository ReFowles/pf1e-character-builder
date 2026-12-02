<script lang="ts">
  import { make } from '../../lib/model/defaults';
  import { app } from '../../lib/state.svelte';
  import { keepSize } from '../../lib/ui/keepSize.svelte';
  import Section from '../../lib/ui/Section.svelte';
  import Stat from '../../lib/ui/Stat.svelte';
  import Field from '../../lib/ui/Field.svelte';
  import NumInput from '../../lib/ui/NumInput.svelte';
  import DynamicList from '../../lib/ui/DynamicList.svelte';
  import BonusList from '../../lib/ui/BonusList.svelte';
  import NoteList from '../../lib/ui/NoteList.svelte';
  import { breakdown, fmt, notesTip, plusNotation, tipLines } from '../../lib/ui/format';
  import { rollable } from '../../lib/dice/rollable';
  import DbPicker from '../../lib/ui/DbPicker.svelte';
  import type { DbItem } from '../../lib/db/types';
  import { parseGp } from '../../lib/model/migrate';
  import { iterativeText, iteratives } from '../../lib/rules/tables';
  import BreakdownList from '../../lib/ui/BreakdownList.svelte';
  import Iterative from '../../lib/ui/Iterative.svelte';
  import EditMode from '../../lib/ui/EditMode.svelte';
  import Select, { opts } from '../../lib/ui/Select.svelte';
  import { ABILITY_OPTIONS } from '../../lib/ui/options';
  import { partsOf } from '../../lib/dice/roll';
  import { roll } from '../../lib/dice/rolls.svelte';
  import { critMultiplier, damageNotation, multiplyNotation, parseNotation, formatNotation } from '../../lib/dice/notation';
  import type { Item, Weapon } from '../../lib/model/types';
  import { ammoFor, unitValue, unitWeight } from '../../lib/rules/items';
  import { findSpecial } from '../../lib/rules/specials';
  import Settings from '@lucide/svelte/icons/settings';
  import ItemSettingsDialog, { type SettingsTarget } from '../character/ItemSettingsDialog.svelte';
  import type { WeaponDerived } from '../../lib/rules/derive';
  import { splitCrit } from '../../lib/model/crit';
  import { gearValue, isMasterwork, plainPrice } from '../../lib/rules/gear';
  import { round2 } from '../../lib/rules/math';
  import { MATERIALS, materialOptions } from '../../lib/rules/materials';
  import DurabilityFields from '../../lib/ui/DurabilityFields.svelte';
  import InfoTips from '../../lib/ui/InfoTips.svelte';
  import { ensureUnarmed, isMonkWeapon, removeUnarmed } from '../../lib/rules/unarmed';

  function addWeapon(it: DbItem) {
    const w = it.weapon!;
    const ranged = w.handedness === 'ranged';
    c.weapons.push({
      ...make.weapon(),
      name: it.name,
      kind: ranged ? 'ranged' : 'melee',
      attackAbility: ranged ? 'dex' : 'str',
      damageAbility: ranged ? 'none' : 'str',
      damageMultiplier: w.handedness === 'two-handed' ? 1.5 : 1,
      damage: w.damage,
      handedness: (['light', 'one-handed', 'two-handed', 'ranged'] as const).find((h) => h === w.handedness) ?? '',
      ...splitCrit(w.crit),
      range: w.range,
      type: w.type,
      weight: it.weight,
      price: parseGp(it.price),
      flurry: isMonkWeapon(it.name),
    });
  }


  const c = $derived(app.char);
  const d = $derived(app.d);

  const hasUnarmed = $derived(c.weapons.some((w) => w.unarmed));
  function toggleUnarmed() {
    if (hasUnarmed) removeUnarmed(c);
    else ensureUnarmed(c);
  }

  const HANDEDNESS = [
    { value: '' as const, label: '—' },
    { value: 'light' as const, label: 'Light' },
    { value: 'one-handed' as const, label: 'One-handed' },
    { value: 'two-handed' as const, label: 'Two-handed' },
    { value: 'ranged' as const, label: 'Ranged' },
  ];
  const KEYS = ['attack', 'attack.melee', 'attack.ranged', 'attack.extra', 'attack.extra.melee', 'attack.extra.ranged', 'damage', 'damage.melee', 'damage.ranged', 'cmb'];

  const COLUMNS = ['Weapon', 'Attack', 'Damage', 'Critical', 'Range', 'Type'];
  const weaponName = (w: Weapon) => w.name || 'Weapon';
  /** Ammo hover: value and weight of what's left. */
  const ammoTip = (a: Item) => {
    const each = unitValue(a);
    return `${a.quantity} × ${each.toLocaleString()} gp = ${round2(each * a.quantity).toLocaleString()} gp · ${round2(unitWeight(a) * a.quantity)} lb`;
  };
  /** The ammunition whose settings are open. */
  let ammoSettings = $state<SettingsTarget | null>(null);
  /** New ammunition goes into Equipment and is linked to the weapon. */
  function addAmmo(w: Weapon, item: Item) {
    c.items.push(item);
    w.ammoIds.push(item.id);
  }
  /** Attack hover: bonus sources, macro dice and situational notes for the weapon's kind. */
  const attackTip = (w: Weapon, wd: WeaponDerived) =>
    tipLines(breakdown(wd.attackBreakdown), ...wd.attackDice.map((x) => `${plusNotation(x.notation)} ${x.label}`), notesTip(d.notes.attack[w.kind])) ?? '';
  /** Damage hover: dice (and their size before a size change), bonus sources and extra dice. */
  const damageTip = (w: Weapon, wd: WeaponDerived) =>
    [
      `${wd.damageDice || '—'}${wd.damageDice !== wd.baseDice ? ` (${wd.baseDice} before size change)` : ''}`,
      wd.unarmed && (w.damage.trim() ? `Typed dice; clear them for ${wd.unarmed.dice} (${wd.unarmed.source})` : `Unarmed: ${wd.unarmed.source}`),
      wd.unarmed?.nonlethalDice && !w.damage.trim() && `${wd.unarmed.nonlethalDice} when dealing nonlethal damage`,
      wd.unarmed && !wd.unarmed.lethal && 'Nonlethal: −4 to attack to deal lethal damage. Provokes attacks of opportunity without Improved Unarmed Strike.',
      breakdown(wd.damageBreakdown),
      ...wd.extraDamage.map((x) => `${plusNotation(x.notation)} ${x.type || x.macro || 'extra'}${x.macro ? ` (${x.macro})` : ''}, not multiplied on a critical`),
    ]
      .filter(Boolean)
      .join('\n');
  function rollDamage(w: Weapon, wd: WeaponDerived, crit = false) {
    const notation = damageNotation(wd.damageDice, wd.damageBonus);
    if (!notation) return app.notify(`Enter dice for ${weaponName(w)} (e.g. 1d8) to roll damage.`);
    // A broken weapon crits at ×2.
    const times = crit ? critMultiplier(wd.crit) : 1;
    const n = parseNotation(notation)!;
    // "dice" mode rolls the multiplied dice; "total" mode rolls normally and multiplies the result.
    const byDice = crit && app.char.critMode === 'dice';
    void roll({
      title: `${weaponName(w)} ${crit ? `critical ×${times}` : 'damage'}`,
      notation: formatNotation(byDice ? multiplyNotation(n, times) : n),
      parts: partsOf(wd.damageBreakdown).map((p) => (byDice ? { ...p, value: p.value * times } : p)),
      multiplier: crit && !byDice ? times : 1,
      // Extra dice (Flaming, sneak attack…) aren't multiplied on a critical.
      extras: wd.extraDamage.map((x) => ({ label: x.type || x.macro || 'extra', notation: x.notation })),
    });
  }

  /** The hover tooltips of this section, spelled out for the ℹ popover (phones have no hover). */
  const TIPS = [
    ['Hardness and HP (Edit)', 'Hardness and hit points of the item. Leave them blank to use the default for its type, material and enhancement; the HP box on the left is hit points left. A damaged item shows "hp left/max" and is broken at half its hit points.'],
    ['Enhancement', "The weapon's enhancement bonus, added to attack and damage."],
    ['Mwk', 'Masterwork: +1 to attack rolls (+300 gp). Enhanced weapons and some special materials are always masterwork, so the box is locked on.'],
    ['Quantity ×', 'How many you carry; weight and value count each.'],
    ['nonlethal chip', 'Untrained unarmed strikes deal nonlethal damage (−4 to attack to deal lethal) and provoke attacks of opportunity.'],
    ['Material chip / Special material', "The material's rules (hardness, what it overcomes, price). A weapon that overcomes damage reduction adds \"Overcomes DR/…\". With no material set the field hints at the options: adamantine, cold iron, darkwood, mithral, alchemical silver."],
    ['Attack', 'Hover (or open this popover) for the full attack breakdown, including every bonus and penalty.'],
    ['Damage dice', 'Blank: an unarmed strike uses the dice worked out from class levels and feats (the source is named). Typed dice override it.'],
    ['crit button', 'Rolls critical damage, multiplied by the weapon\'s critical multiplier.'],
    ['Crit range', 'Threat range: 20 = natural 20 only; 19 for 19–20 (keen weapons, Improved Critical…).'],
    ['Flurry line', 'The flurry attack line names its source and the penalty applied to every attack of the full attack.'],
    ['Apply extra damage', 'Rolled with this weapon\'s damage while checked.'],
    ['Extra dice', 'Dice rolled with this weapon\'s damage and never multiplied on a critical (Flaming, sneak attack…).'],
    ['Extra dice chip', 'Click to switch it on (rolled with damage) or off. Dashed chips come from an active macro: switch those off in Macros.'],
    ['Ammunition row', 'Hover for its details. − uses one, + adds one.'],
    ['Ammo', 'Ammunition is kept in Equipment. A weapon lists the stacks it fires; − and + spend and add pieces there. Two weapons can share a stack: pick it from "Use ammo from gear…".'],
    ['Ammo gear button', 'Enhancement, masterwork, material, special abilities, price and weight of one piece.'],
    ['Ammo ✕', 'Stops using the stack with this weapon. It stays in Equipment.'],
    ['Special abilities', 'Flaming, keen, holy… priced as extra enhancement. Abilities that add dice add an Extra damage row; keen doubles the threat range shown.'],
    ['+ Ammo', 'Track another kind of ammunition (cold iron arrows, +1 bolts…).'],
    ['NP', 'Not proficient: −4 to attack rolls.'],
    ['Handedness', 'Light, one-handed or two-handed (alchemical silver is priced by it).'],
    ['Qty', 'How many you carry; weight and value count each.'],
    ['Value', 'Includes masterwork (+300) and enhancement (bonus² × 2,000).'],
    ['Away', "Stashed (at camp, on a mount): its weight doesn't count."],
    ['Flurry', 'Usable in a flurry (unarmed strikes, monk weapons): shows the flurry attack line.'],
    ['+ / − Unarmed strike', 'Adds an unarmed strike row (dice from class levels and feats), or removes it.'],
  ] as const;
</script>

<Section id="offense" editable>
  {#snippet info()}
    <BreakdownList
      items={[
        { label: 'BAB', total: { total: d.bab, parts: [] } },
        { label: 'Melee', total: d.attack.melee },
        { label: 'Ranged', total: d.attack.ranged },
        { label: 'CMB', total: d.cmb },
        ...c.weapons.filter((w) => d.weapons[w.id] && !w.hidden).map((w) => ({ label: `${w.name || 'Weapon'} attack`, total: d.weapons[w.id].attackBreakdown })),
      ]}
    />
    <p>Ranged weapons track ammunition: one row per kind (arrows, cold iron arrows…) with − to use one. Dashed chips are extra dice from active macros.</p>
    <p><strong>Unarmed strike</strong> works out its own dice when Damage is blank: 1d3 nonlethal, lethal with Improved Unarmed Strike, and the monk table for monk and brawler levels and archetypes that use it (Sacred Fist, Iroran Paladin, Iron-Ring Striker, Sohei, Water Dancer…), scaled for size. The best class counts; only archetypes that say so stack. Picking those classes, archetypes or the feat adds the row; the button beside Find weapon adds or removes it.</p>
    <p><strong>Flurry</strong>: weapons marked Flurry show a second attack line for Flurry of Blows (monk: −2, monk level as BAB, extra attacks at 1st, 8th, 15th; unchained monk: extra attacks at full bonus at 1st and 11th) or Brawler's Flurry (−2, extra attacks at 2nd, 8th, 15th). Sacred Fist and Elemental Ascetic flurry like a monk on their own BAB; Sensei, Tetori, Water Dancer and Strangler don't flurry.</p>
    <p>Extra attacks come every 5 points of BAB above +5 (−5 each). Haste and Rapid Shot add one more at your highest bonus (the <em>Extra attacks</em> bonus key; ki and similar can use it too), shown on every weapon's attack line and flurry.</p>
    <p>Damage adds the damage ability modifier × its multiplier (½ off-hand, 1½ two-handed), enhancement and damage bonuses.</p>
    <InfoTips tips={TIPS} />
  {/snippet}
  <div class="grid grid-cols-4 gap-2">
    <Stat label="BAB" value={d.bab} size="md" />
    <Stat label="Melee" value={d.attack.melee} display={iterativeText(d.bab, d.attack.melee.total, d.extraAttacks.melee)} attacks={iteratives(d.bab, d.extraAttacks.melee).map((b) => b + d.attack.melee.total - d.bab)} size="md" roll={{ title: 'Melee attack', extras: d.attackDice.melee }} notes={d.notes.attack.melee} />
    <Stat label="Ranged" value={d.attack.ranged} display={iterativeText(d.bab, d.attack.ranged.total, d.extraAttacks.ranged)} attacks={iteratives(d.bab, d.extraAttacks.ranged).map((b) => b + d.attack.ranged.total - d.bab)} size="md" roll={{ title: 'Ranged attack', extras: d.attackDice.ranged }} notes={d.notes.attack.ranged} />
    <Stat label="CMB" value={d.cmb} size="md" roll={{ title: 'Combat maneuver' }} notes={d.notes.cmb} />
  </div>

  <EditMode>{#snippet children(editing)}
  <div class="weapon-list flex flex-col gap-2">
  <DynamicList bind:items={c.weapons} empty="No weapons yet." hidden={(w) => w.hidden} toggleHidden={(w) => (w.hidden = !w.hidden)} dimmed={(w) => w.notCarried}>
    {#snippet item(w)}
      {@const wd = d.weapons[w.id]}
      <div class="weapon-grid">
        {#if editing}
          <div class="flex items-end gap-1">
            <Field label="Enh" class="w-11 shrink-0 text-center">
              <NumInput bind:value={w.enhancement} signed aria-label="Enhancement" title="Enhancement bonus" />
            </Field>
            <Field label="Weapon" class="flex-1">
              <input class="w-full min-w-0 font-semibold" bind:value={w.name} aria-label="Weapon name" />
            </Field>
          </div>
        {:else}
          <Field label="Weapon">
            <div class="flex items-center gap-1">
              {#if w.enhancement}
                <span class="font-semibold tabular-nums" title="Enhancement bonus">{fmt(w.enhancement)}</span>
              {:else if w.masterwork}
                <span class="text-xs font-semibold" title="Masterwork: +1 to attack rolls">Mwk</span>
              {/if}
              <input class="w-full min-w-0 font-semibold" bind:value={w.name} aria-label="Weapon name" />
              {#if w.quantity > 1}<span class="text-sm whitespace-nowrap tabular-nums opacity-70" title="Quantity">×{w.quantity}</span>{/if}
              {#if wd?.durability}<DurabilityFields item={w} d={wd.durability} name={weaponName(w)} editing={false} />{/if}
              {#if wd?.unarmed && !wd.unarmed.lethal}<span class="chip shrink-0 py-0 text-[0.65rem]" title="Untrained unarmed strikes deal nonlethal damage (−4 to attack to deal lethal) and provoke attacks of opportunity">nonlethal</span>{/if}
              {#if w.material}<span class="chip shrink-0 py-0 text-[0.65rem]" title="{MATERIALS[w.material].summary}{wd?.overcomes ? ` Overcomes DR/${wd.overcomes}.` : ''}">{MATERIALS[w.material].name.toLowerCase()}</span>{/if}
              {#each w.specials as sp (sp.id)}{#if sp.name.trim()}<span class="chip shrink-0 py-0 text-[0.65rem]" title={findSpecial(sp.name, 'weapon')?.summary}>{sp.name.toLowerCase()}</span>{/if}{/each}
            </div>
          </Field>
        {/if}
        <div class="field" title={wd ? attackTip(w, wd) : ''}>
          <div class="px-1 leading-7 font-bold tabular-nums">
            <Iterative text={wd?.attacks.map(fmt).join('/') ?? ''} onroll={wd ? { title: `${weaponName(w)} attack`, bonus: wd.attacks[0], parts: partsOf(wd.attackBreakdown), extras: wd.attackDice, tip: attackTip(w, wd), bonuses: wd.attacks } : undefined} />
          </div>
          <span class="field-label">Attack</span>
        </div>
        <Field label="Damage">
          {#if editing}
            <div class="flex items-center gap-0.5">
              <input class="w-16 min-w-0" bind:value={w.damage} placeholder={wd?.unarmed ? wd.unarmed.dice : '1d8'} aria-label="Damage dice" title={wd?.unarmed ? `Blank: ${wd.unarmed.dice} from ${wd.unarmed.source}. Typed dice override it.` : undefined} />
              {#if wd && wd.damageBonus !== 0}<span class="font-bold whitespace-nowrap tabular-nums">{fmt(wd.damageBonus)}</span>{/if}
            </div>
          {:else}
            <!-- Dice (adjusted for size changes) with the modifier right after: 2d6+8. -->
            <div class="flex items-center gap-0.5 px-1 leading-7 font-bold whitespace-nowrap tabular-nums">
              {#if wd}
                <span use:rollable={{ title: `${weaponName(w)} damage`, roll: () => rollDamage(w, wd), tip: damageTip(w, wd) }}>{wd.damageDice || '—'}{wd.damageBonus !== 0 ? fmt(wd.damageBonus) : ''}</span>
                <button type="button" class="icon-btn h-5 px-1 text-[0.6rem] font-normal print:hidden" title="Roll critical damage (×{critMultiplier(wd.crit)})" aria-label="Roll {weaponName(w)} critical damage" onclick={() => rollDamage(w, wd, true)}>crit</button>
              {/if}
            </div>
          {/if}
        </Field>
        <Field label="Critical">
          {#if editing}
            <div class="flex items-center gap-0.5">
              <NumInput class="w-12 shrink-0" bind:value={w.critRange} aria-label="Crit range" title="Threat range: 20 = natural 20 only; 19 for 19–20 (keen weapons, improved critical…)" />
              <span class="opacity-60">–20/</span>
              <input class="w-14 min-w-0" bind:value={w.crit} placeholder="×2" aria-label="Crit multiplier" />
            </div>
          {:else}
            <div class="px-1 leading-7 whitespace-nowrap">{(wd?.critRange ?? w.critRange) !== 20 ? `${wd?.critRange ?? w.critRange}–20/` : ''}{wd?.crit ?? w.crit}</div>
          {/if}
        </Field>
        <Field label="Range">
          {#if editing}<input class="w-20 sm:w-full" bind:value={w.range} aria-label="Range" />{:else}<div class="px-1 leading-7 whitespace-nowrap">{w.range || '—'}</div>{/if}
        </Field>
        <Field label="Type">
          {#if editing}<input class="w-14 sm:w-full" bind:value={w.type} placeholder="S/P/B" aria-label="Type" />{:else}<div class="px-1 leading-7 whitespace-nowrap">{w.type}</div>{/if}
        </Field>
      </div>
      {#each wd?.flurries ?? [] as f (f.name + f.source)}
        <div class="mt-1 flex flex-wrap items-baseline gap-x-2 text-sm" title="{f.name} ({f.source}) as a full-attack action{f.penalty ? `: ${f.penalty} on every attack` : ''}">
          <span class="field-label">{f.name}</span>
          <span class="font-bold tabular-nums">
            <Iterative
              text={f.attacks.map(fmt).join('/')}
              onroll={wd ? { title: `${weaponName(w)} ${f.name.toLowerCase()}`, bonus: f.attacks[0], bonuses: f.attacks, parts: [...partsOf(wd.attackBreakdown), ...(f.attacks[0] !== wd.attacks[0] ? [{ source: f.name, value: f.attacks[0] - wd.attacks[0] }] : [])], extras: wd.attackDice, tip: attackTip(w, wd) } : undefined}
            />
          </span>
        </div>
      {/each}
      {#if editing}
        <div class="mt-1 flex flex-wrap items-end gap-x-3 gap-y-1">
          {#each w.extraDamage as x, i (x.id)}
            <div class="flex items-end gap-1">
              <input type="checkbox" class="mb-5" bind:checked={x.active} aria-label="Apply extra damage" title="Rolled with this weapon's damage while checked" />
              <Field label="Extra dice" class="w-20"><input bind:value={x.dice} placeholder="1d6" aria-label="Extra damage dice" /></Field>
              <Field label="Damage type" class="w-24"><input bind:value={x.type} placeholder="fire" aria-label="Extra damage type" /></Field>
              <button type="button" class="icon-btn mb-4 text-accent" aria-label="Remove extra damage" onclick={() => w.extraDamage.splice(i, 1)}>✕</button>
            </div>
          {/each}
          <button
            type="button"
            class={['btn text-xs print:hidden', { 'mb-4': w.extraDamage.length }]}
            title="Dice rolled with this weapon's damage and never multiplied on a critical (Flaming, sneak attack…)"
            onclick={() => w.extraDamage.push(make.extraDamage())}>+ Extra damage</button
          >
        </div>
      {:else if w.extraDamage.some((x) => x.dice) || wd?.extraDamage.some((x) => x.macro)}
        <!-- Click a chip to switch it on or off (sneak attack only when the target is flanked or denied Dex). -->
        <div class="mt-1 flex flex-wrap items-center gap-1">
          {#each w.extraDamage.filter((x) => x.dice) as x (x.id)}
            <button
              type="button"
              class={['chip tabular-nums', { 'line-through opacity-50': !x.active }]}
              aria-pressed={x.active}
              title={x.active ? 'Rolled with damage; click to switch off' : 'Off; click to roll it with damage'}
              onclick={() => (x.active = !x.active)}>+{x.dice}{x.type ? ` ${x.type}` : ''}</button
            >
          {/each}
          {#each wd?.extraDamage.filter((x) => x.macro) ?? [] as x, i (i)}
            <span class="chip border-dashed tabular-nums" title="From the {x.macro} macro; switch it off in Macros">{plusNotation(x.notation)}{x.type ? ` ${x.type}` : ''}</span>
          {/each}
          <span class="field-label">Extra damage</span>
        </div>
      {/if}
      {#if editing || w.notes.trim()}
        <textarea use:keepSize={`${w.id}:notes`} rows="1" class={['mt-1 w-full text-xs', { 'print:hidden': !w.notes.trim() }]} bind:value={w.notes} placeholder="Notes (special abilities, materials…)" aria-label="{weaponName(w)} notes"></textarea>
      {/if}
      {@const ammo = ammoFor(c.items, w)}
      {#if w.kind === 'ranged' || ammo.length}
        {@const spare = c.items.filter((it) => it.ammo && !w.ammoIds.includes(it.id))}
        <!-- Ammunition lives in Equipment; a weapon links to the stacks it fires, so two bows can share arrows. Counts stay blank on paper for pencil. -->
        <div class={['mt-1 flex flex-wrap items-center gap-1', { 'print:hidden': !ammo.length }]}>
          <span class="field-label">Ammo</span>
          {#each ammo as a (a.id)}
            <div class="flex flex-wrap items-center gap-0.5 rounded-sm border border-ink/20 px-1" title={ammoTip(a)}>
              {#if !editing && a.ammo?.enhancement}<span class="text-sm font-semibold tabular-nums">{fmt(a.ammo.enhancement)}</span>{/if}
              <input class="h-6 w-28 min-w-0 border-0 bg-transparent px-0.5 text-sm" bind:value={a.name} placeholder="arrows" aria-label="Ammo kind" />
              <button type="button" class="icon-btn size-5 print:hidden" aria-label="Use one {a.name || 'ammo'}" title="Use one" onclick={() => (a.quantity = Math.max(0, a.quantity - 1))}>−</button>
              <NumInput class="h-6 w-10 font-bold print:invisible" bind:value={a.quantity} aria-label="{a.name || 'Ammo'} count" />
              <button type="button" class="icon-btn size-5 print:hidden" aria-label="Add one {a.name || 'ammo'}" title="Add one" onclick={() => a.quantity++}>+</button>
              {#if editing}
                <button type="button" class="icon-btn size-5 print:hidden" title="Enhancement, material, special abilities, price and weight" aria-label="Settings for {a.name || 'ammo'}" onclick={() => (ammoSettings = { kind: 'item', item: a })}><Settings size={13} /></button>
                <button type="button" class="icon-btn size-5 text-accent print:hidden" title="Stop using it with this weapon; it stays in Equipment" aria-label="Unlink {a.name || 'ammo'}" onclick={() => (w.ammoIds = w.ammoIds.filter((id) => id !== a.id))}>✕</button>
              {/if}
            </div>
          {/each}
          {#if spare.length}
            <Select
              class="h-6 w-36 text-xs print:hidden"
              value={null}
              options={[{ value: null as string | null, label: 'Use ammo from gear…' }, ...spare.map((it) => ({ value: it.id as string | null, label: `${it.name || 'Ammo'} (${it.quantity})` }))]}
              aria-label="Link ammunition from Equipment to {weaponName(w)}"
              title="Ammunition already in Equipment (another weapon's arrows, say)"
              onchange={(id) => id && w.ammoIds.push(id)}
            />
          {/if}
          <button type="button" class="text-xs underline opacity-70 hover:opacity-100 print:hidden" title="A new kind of ammunition (cold iron arrows, +1 bolts…), added to Equipment and linked to this weapon" onclick={() => addAmmo(w, make.ammoItem())}>+ Ammo</button>
          {#if editing}
            <DbPicker kind="items" label="Find ammo" filter={(it) => it.category === 'ammo'} onpick={(it) => addAmmo(w, { ...make.ammoItem(it.name), price: parseGp(it.price), weight: it.weight })}>
              {#snippet detail(it)}{it.price} · {it.weight} lb each{/snippet}
            </DbPicker>
          {/if}
        </div>
      {/if}
      {#if editing}
        <div class="mt-1 grid grid-cols-3 items-end gap-2 border-t border-ink/10 pt-1 sm:grid-cols-11 print:hidden">
          <Field label="Kind">
            <Select bind:value={w.kind} options={opts(['melee', 'ranged'] as const)} />
          </Field>
          <Field label="Atk abil">
            <Select bind:value={w.attackAbility} options={ABILITY_OPTIONS} />
          </Field>
          <Field label="NP" class="items-center"><input type="checkbox" class="mb-1" bind:checked={w.nonProficient} aria-label="Not proficient" title="Not proficient: −4 to attack rolls" /></Field>
          <Field label="Mwk" class="items-center">
            <input
              type="checkbox"
              class="mb-1"
              disabled={w.enhancement > 0 || !!(w.material && MATERIALS[w.material].masterwork)}
              bind:checked={() => isMasterwork(w), (v) => (w.masterwork = v)}
              aria-label="Masterwork"
              title={w.enhancement > 0 ? 'Enhanced weapons are always masterwork' : w.material && MATERIALS[w.material].masterwork ? `${MATERIALS[w.material].name} weapons are always masterwork` : 'Masterwork: +1 to attack rolls and +300 gp'}
            />
          </Field>
          <Field label="Material" class="col-span-2">
            <Select bind:value={w.material} options={materialOptions('weapon')} aria-label="Special material" title={w.material ? MATERIALS[w.material].summary : 'Special material: adamantine, cold iron, darkwood, mithral, alchemical silver'} />
          </Field>
          <button type="button" class="btn col-span-2 self-end text-xs" title="Flaming, keen, holy…: priced as extra enhancement" onclick={() => (ammoSettings = { kind: 'weapon', piece: w })}>Special abilities{w.specials.length ? ` (${w.specials.length})` : ''}…</button>
          <Field label="Hands">
            <Select bind:value={w.handedness} options={HANDEDNESS} aria-label="Handedness" title="Light, one-handed or two-handed (alchemical silver is priced by it)" />
          </Field>
          <Field label="Atk misc"><NumInput bind:value={w.attackMisc} signed /></Field>
          <Field label="Dmg abil">
            <Select bind:value={w.damageAbility} options={[{ value: 'none' as const, label: 'None' }, ...ABILITY_OPTIONS]} />
          </Field>
          <Field label="× abil">
            <Select
              bind:value={w.damageMultiplier}
              options={[
                { value: 0.5, label: '½ (off-hand)' },
                { value: 1, label: '1' },
                { value: 1.5, label: '1½ (two-handed)' },
              ]}
            />
          </Field>
          <Field label="Dmg misc"><NumInput bind:value={w.damageMisc} signed /></Field>
          <Field label="Qty"><NumInput bind:value={w.quantity} aria-label="Quantity" title="How many you carry; weight and value count each" /></Field>
          <Field label="Wt ea."><NumInput bind:value={w.weight} aria-label="Weight of one" /></Field>
          <Field label="gp ea.">
            <!-- Shows the full value (masterwork and enhancement included); typing sets the plain price underneath. -->
            <NumInput bind:value={() => wd?.value ?? w.price, (v) => (w.price = plainPrice(v, w, 'weapon'))} aria-label="Value in gp" title="Includes masterwork (+300) and enhancement (bonus² × 2,000)" />
          </Field>
          <label class="flex items-center gap-1 self-end pb-1 text-xs" title="Stashed (at camp, on a mount): its weight doesn't count"><input type="checkbox" bind:checked={w.notCarried} />Away</label>
          {#if w.flurry || d.flurries.length}<label class="flex items-center gap-1 self-end pb-1 text-xs" title="Usable in a flurry (unarmed strikes, monk weapons): shows the flurry attack line"><input type="checkbox" bind:checked={w.flurry} />Flurry</label>{/if}
          {#if wd?.durability}<div class="col-span-full self-end"><DurabilityFields item={w} d={wd.durability} name={weaponName(w)} editing /></div>{/if}
        </div>
      {/if}
    {/snippet}
    {#snippet blank()}
      <div class="weapon-grid">
        {#each COLUMNS as l (l)}<div class="field"><div class="h-5 border-b border-ink/30"></div><span class="field-label">{l}</span></div>{/each}
      </div>
    {/snippet}
    {#snippet tools()}
      <button type="button" class="btn text-xs" title={hasUnarmed ? 'Remove the unarmed strike row' : 'Add an unarmed strike row (dice from class levels and feats)'} onclick={toggleUnarmed}>{hasUnarmed ? '− Unarmed strike' : '+ Unarmed strike'}</button>
      <button type="button" class="add-btn" onclick={() => c.weapons.push(make.weapon())}>+ Weapon</button>
      <DbPicker kind="items" label="Find weapon" filter={(it) => !!it.weapon} onpick={addWeapon}>
        {#snippet detail(it)}{it.weapon?.damage} · {it.weapon?.crit} · {it.weapon?.handedness} · {it.weight} lb{/snippet}
      </DbPicker>
    {/snippet}
  </DynamicList>
  </div>
  {/snippet}</EditMode>
  <div class="print:hidden"><BonusList keys={KEYS} label="Attack / damage bonuses" placeholder="Source (e.g. Weapon Focus)" /></div>
  <NoteList keys={['attack', 'attack.melee', 'attack.ranged', 'cmb']} placeholder="+1 vs orcs" />
  <ItemSettingsDialog bind:target={ammoSettings} />
</Section>
