<script lang="ts">
  import Subsection from '../../lib/ui/Subsection.svelte';
  import { keepSize } from '../../lib/ui/keepSize.svelte';
  import { make } from '../../lib/model/defaults';
  import { uid } from '../../lib/model/id';
  import { partsOf } from '../../lib/dice/roll';
  import { rollable } from '../../lib/dice/rollable';
  import { roll } from '../../lib/dice/rolls.svelte';
  import { spellDamageNotation, spellLevels } from '../../lib/dice/notation';
  import type { SpellEntry, Spellcasting } from '../../lib/model/types';
  import { SPELL_TABLES, spellRanges } from '../../lib/rules/spellTables';
  import { slug } from '../../lib/slug';
  import type { DbBuff, DbSpell } from '../../lib/db/types';
  import { loadDb } from '../../lib/db';
  import { findBuff, macroFor, macroFromBuff } from '../../lib/rules/buffMacros';
  import { app } from '../../lib/state.svelte';
  import Field from '../../lib/ui/Field.svelte';
  import NumInput from '../../lib/ui/NumInput.svelte';
  import UsesTracker from '../../lib/ui/UsesTracker.svelte';
  import DynamicTable from '../../lib/ui/DynamicTable.svelte';
  import DbPicker from '../../lib/ui/DbPicker.svelte';
  import Section from '../../lib/ui/Section.svelte';
  import InfoTips from '../../lib/ui/InfoTips.svelte';
  import EditMode from '../../lib/ui/EditMode.svelte';
  import { removeSpellBlock, spellSectionId, spellSectionTitle } from '../../lib/spellBlocks';
  import { breakdown, fmt, notesTip, tipLines } from '../../lib/ui/format';
  import NoteList from '../../lib/ui/NoteList.svelte';
  import Select, { opts } from '../../lib/ui/Select.svelte';
  import { ABILITY_OPTIONS, classOptions } from '../../lib/ui/options';

  interface Props {
    block: Spellcasting;
  }
  let { block: b }: Props = $props();

  const c = $derived(app.char);
  const d = $derived(app.d.spellcasting[b.id]);

  // Buff spells (bless, haste) can become macros; the buff list loads once a block has spells.
  let buffs = $state<DbBuff[]>([]);
  $effect(() => {
    if (b.spells.length && !buffs.length) loadDb('buffs').then((x) => (buffs = x)).catch(() => {});
  });
  /** The buff behind a spell, when the sheet has no macro for it yet. */
  const buffToAdd = (s: SpellEntry) => {
    const buff = s.name.trim() ? findBuff(buffs, s.name) : undefined;
    return buff && !macroFor(c, buff) ? buff : undefined;
  };
  function makeMacro(buff: DbBuff) {
    c.macros.push(macroFromBuff(buff));
    app.notify(`${buff.name} added to Macros (Core tab): switch it on there.`);
  }
  const title = $derived(spellSectionTitle(c, b));
  const ranges = $derived(spellRanges(d?.casterLevel ?? 0));
  const manual = $derived(!b.table);
  let showAll = $state(false);
  // Wide screens and print split the slot table into 0–4 and 5–9 (matches `print` too, so it follows printing).
  let wide = $state(false);
  $effect(() => {
    const mq = matchMedia('(min-width: 1024px), print');
    const update = () => (wide = mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  });
  const ORD = ['0', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th'];

  const DETAIL_PRESETS: Record<string, string[]> = {
    cleric: ['Domain', 'Domain'],
    wizard: ['School', 'Opposition school', 'Opposition school', 'Arcane bond'],
    sorcerer: ['Bloodline'],
    bloodrager: ['Bloodline'],
    oracle: ['Mystery', 'Curse'],
    witch: ['Patron', 'Familiar'],
    druid: ['Nature bond'],
    shaman: ['Spirit'],
    inquisitor: ['Domain / Inquisition'],
    summoner: ['Eidolon'],
    'unchained-summoner': ['Eidolon'],
    paladin: ['Divine bond'],
    magus: ['Arcane pool'],
  };
  const presetId = $derived(c.classes.find((k) => k.id === b.classId)?.presetId ?? '');
  const castable = (lvl: number) => d?.slots[lvl] != null || d?.known[lvl] != null || b.spells.some((s) => s.level === lvl);
  // Manual blocks always show every level so slots can be entered anywhere.
  const levels = $derived(ORD.map((_, lvl) => lvl).filter((lvl) => manual || showAll || castable(lvl)));

  const split = $derived(wide && levels.some((l) => l > 4) && levels.some((l) => l <= 4));

  // Offer the class's usual details (domains, school...) until any detail exists.
  const suggested = $derived(b.details.length ? ['Detail'] : (DETAIL_PRESETS[presetId] ?? ['Detail']));
  function addDetails() {
    for (const label of suggested) b.details.push({ id: uid(), label, value: '' });
  }

  const parseSlot = (raw: string) => {
    const v = raw.trim();
    return v === '' || v === '-' || !Number.isFinite(Number(v)) ? null : Number(v);
  };

  const spellsAt = (lvl: number, domain = false) => b.spells.filter((s) => s.level === lvl && !!s.domain === domain);

  // Spell lists are keyed by class (wizard, sorcerer...). Unchained presets map to their list.
  const classKey = $derived.by(() => {
    const k = c.classes.find((x) => x.id === b.classId);
    if (!k) return '';
    if (k.presetId === 'unchained-summoner' || (/summoner/i.test(k.name) && /unchained/i.test(k.name))) return 'summonerUnchained';
    return (k.presetId ?? slug(k.name)).replace(/^unchained-/, '');
  });
  const className = $derived(c.classes.find((x) => x.id === b.classId)?.name ?? '');

  function addFromDb(sp: DbSpell, fallbackLevel: number, domain = false) {
    const level = domain ? fallbackLevel : (sp.levels[classKey] ?? fallbackLevel);
    b.spells.push({
      ...make.spell(level),
      domain,
      name: sp.name,
      school: sp.school,
      duration: sp.duration,
      range: sp.range,
      save: sp.save,
      sr: sp.sr,
      notes: sp.summary,
    });
  }
  const removeSpell = (s: SpellEntry) => b.spells.splice(b.spells.indexOf(s), 1);

  // Spells with a rollable attack or damage show them in the Rolls column; the editor opens per spell.
  let rollEditor = $state<Record<string, boolean>>({});
  const spellName = (s: SpellEntry) => s.name || 'Spell';
  const touch = (s: SpellEntry) => (s.attack === 'melee' ? 'melee touch' : 'ranged touch');
  const attackTotal = (s: SpellEntry) => (s.attack === 'melee' ? app.d.attack.melee : app.d.attack.ranged);
  const attackBonus = (s: SpellEntry) => attackTotal(s).total + s.attackMisc;
  const attackParts = (s: SpellEntry) => [...partsOf(attackTotal(s)), ...(s.attackMisc ? [{ source: 'Misc', value: s.attackMisc }] : [])];
  const damageText = (s: SpellEntry) => spellDamageNotation(s, d?.casterLevel ?? 0);
  function rollSpellDamage(s: SpellEntry) {
    const notation = damageText(s);
    if (!notation) return app.notify(`Enter dice for ${spellName(s)} (e.g. 1d6) to roll damage.`);
    const levels = spellLevels(d?.casterLevel ?? 0, s.damageMax);
    const base = s.damageBonus;
    void roll({
      title: `${spellName(s)} damage`,
      subtitle: title,
      notation,
      parts: [
        ...(s.damageBonusPerLevel ? [{ source: `${fmt(s.damageBonusPerLevel)} × ${levels} caster level${levels === 1 ? '' : 's'}`, value: s.damageBonusPerLevel * levels }] : []),
        ...(base ? [{ source: 'Misc', value: base }] : []),
      ],
    });
  }
  /** Situational notes for a casting stat (Elven Magic's +2 vs spell resistance). */
  const castNotes = (keys: string[]) => app.d.notes.casting.filter((n) => keys.includes(n.key));

  const TIPS = [
    ['Per day', 'Base slots + ability bonus + misc. Cantrips and orisons are unlimited. Hover or tap a level\'s total to see the split; for level 0 it says they can be cast any number of times, and "Not castable" shows when you have no slots at that level.'],
    ['Domain slot (+N/M)', 'Prepared/total of the extra domain spell slots at that level.'],
    ['Prep', 'How many times the spell is prepared.'],
    ['Rolls', 'The touch attack and damage dice you can roll for this spell.'],
    ['Damage in the accent color', 'Not rollable dice; use a form like 1d6 or 2d8+3.'],
    ['+ Macro', 'Copies the spell\'s bonuses in as a macro (Core tab).'],
    ['Dice/level', 'Rolls the dice once per caster level (fireball: 1d6 per level, max 10).'],
    ['Reset (header)', 'Resets slots and spells used.'],
    ['Remove (header)', 'Removes this spellcasting section.'],
    ['CL', 'Class level (plus prestige levels that advance it, when you have any) + misc + caster level bonuses. Where bonuses change it, the total with misc and bonuses is shown in the caster level tip.'],
    ['Pen', 'Caster level + misc + spell penetration bonuses, rolled against spell resistance.'],
    ['Cnc', 'Caster level + casting ability modifier + misc + concentration bonuses.'],
    ['Domain slots (checkbox)', 'One extra domain spell slot per spell level (clerics).'],
  ] as const;
</script>

{#snippet mark(keys: string[])}{#if castNotes(keys).length}<sup class="ml-0.5 text-xs font-normal opacity-60" aria-label="has situational notes">†</sup>{/if}{/snippet}

{#snippet slotTable(rows: number[])}
  <table class="dyn-table keep-table w-auto text-sm">
    <thead>
      <tr>
        <th>Level</th>
        <th class="text-center">DC</th>
        <th class="text-center">Known</th>
        <th class="text-center" title="Base + ability bonus + misc; cantrips are unlimited">Per day</th>
        {#if b.domainSlot}<th class="text-center">Domain</th>{/if}
        <th class="text-center print:hidden">Base</th>
        <th class="text-center print:hidden">Misc</th>
        <th class="w-px pl-3 text-center whitespace-nowrap">{b.kind === 'prepared' ? 'Prepared' : 'Used'}</th>
      </tr>
    </thead>
    <tbody>
      {#each rows as lvl (lvl)}
        {@const total = d?.slots[lvl]}
        <tr>
          <th class="w-12 align-middle font-display text-sm opacity-100">{ORD[lvl]}</th>
          <td class="w-12 text-center align-middle font-bold">{d?.dcs[lvl]}</td>
          <td class="w-14 align-middle">
            {#if b.table && d?.known[lvl] != null && b.known.every((k) => k === null)}
              <div class="text-center">{d.known[lvl]}</div>
            {:else}
              <input class="num" value={b.known[lvl] ?? d?.known[lvl] ?? ''} placeholder="—" onchange={(e) => (b.known[lvl] = parseSlot(e.currentTarget.value))} aria-label="Spells known level {lvl}" />
            {/if}
          </td>
          <td
            class="w-16 text-center align-middle font-bold"
            title={lvl === 0 ? 'Cantrips and orisons can be cast any number of times' : total == null ? 'Not castable' : `${d?.base[lvl]} base + ${d?.bonus[lvl]} ability + ${(total ?? 0) - (d?.base[lvl] ?? 0) - (d?.bonus[lvl] ?? 0)} misc`}
          >
            {lvl === 0 && (total != null || d?.known[0] != null) ? '∞' : (total ?? '—')}
          </td>
          {#if b.domainSlot}<td class="w-16 text-center align-middle">{d?.domain[lvl] ? `+${d.domain[lvl]}` : ''}</td>{/if}
          <td class="w-14 align-middle print:hidden">
            {#if b.table}
              <div class="text-center opacity-60">{d?.base[lvl] ?? '—'}</div>
            {:else}
              <input class="num" value={b.slots[lvl] ?? ''} placeholder="—" onchange={(e) => (b.slots[lvl] = parseSlot(e.currentTarget.value))} aria-label="Base slots level {lvl}" />
            {/if}
          </td>
          <td class="w-14 align-middle print:hidden"><NumInput bind:value={b.slotsMisc[lvl]} signed aria-label="Misc slots level {lvl}" /></td>
          <td class="w-px pl-3 text-center align-middle whitespace-nowrap">
            {#if b.kind === 'prepared'}
              <span class:text-accent={total != null && (d?.prepared[lvl] ?? 0) > total}>{d?.prepared[lvl] ?? 0}{total != null ? ` / ${total}` : ''}</span>
              {#if d?.domain[lvl]}<span class="ml-1 text-xs opacity-70" title="Domain slot">+{d.domainPrepared[lvl]}/{d.domain[lvl]}</span>{/if}
            {:else if lvl > 0 && total != null && total > 0}
              <div class="flex justify-center"><UsesTracker max={total} bind:used={b.slotsUsed[lvl]} label="Level {lvl} slot" perRow={5} /></div>
            {/if}
          </td>
        </tr>
      {/each}
    </tbody>
  </table>
{/snippet}

{#snippet spellTable(lvl: number, domain: boolean, editing: boolean)}
  {@const prepared = b.kind === 'prepared'}
  {@const tracksUses = prepared && lvl > 0}
  <DynamicTable
    items={spellsAt(lvl, domain)}
    cols={(prepared ? 1 : 0) + (tracksUses ? 1 : 0) + 8}
    reorder={false}
    onremove={removeSpell}
    onadd={() => b.spells.push({ ...make.spell(lvl), domain })}
    addLabel={domain ? 'Domain spell' : `${ORD[lvl]}-level spell`}
    empty={domain ? 'No domain spell.' : 'No spells.'}
  >
    {#snippet head()}
      {#if prepared}<th class="text-center" title="Times prepared">Prep</th>{/if}
      {#if tracksUses}<th>Used</th>{/if}
      <th>Spell</th>
      <th>School</th>
      <th>Duration</th>
      <th>Range</th>
      <th>Save</th>
      <th>SR</th>
      <th title="Touch attack and damage dice you can roll for this spell">Rolls</th>
      <th>Notes</th>
    {/snippet}
    {#snippet row(s)}
      {#if prepared}<td data-label="Prep" class="w-11 align-middle"><NumInput bind:value={s.prepared} aria-label="Times prepared" /></td>{/if}
      {#if tracksUses}
        <td data-label="Used" class="pl-1 align-middle">{#if s.prepared > 0}<UsesTracker max={s.prepared} bind:used={s.used} label="{s.name} cast" perRow={5} />{/if}</td>
      {/if}
      <td data-label="Spell" class="w-36 align-middle"><input class="w-full font-semibold" bind:value={s.name} aria-label="Spell name" /></td>
      <td data-label="School" class="w-24 align-middle"><input class="w-full" bind:value={s.school} aria-label="School" /></td>
      <td data-label="Duration" class="w-28 align-middle"><input class="w-full" bind:value={s.duration} aria-label="Duration" /></td>
      <td data-label="Range" class="w-20 align-middle"><input class="w-full" bind:value={s.range} aria-label="Range" /></td>
      <td data-label="Save" class="w-24 align-middle"><input class="w-full" bind:value={s.save} aria-label="Save" /></td>
      <td data-label="SR" class="w-12 align-middle"><input class="w-full" bind:value={s.sr} aria-label="Spell resistance" /></td>
      <td data-label="Rolls" class="min-w-32 align-middle">
        <div class="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-bold whitespace-nowrap tabular-nums">
          {#if s.attack !== 'none'}
            <span class="inline-flex items-baseline gap-1">
              <span use:rollable={{ title: `${spellName(s)} attack`, subtitle: title, bonus: attackBonus(s), parts: attackParts(s) }}>{fmt(attackBonus(s))}</span>
              <span class="text-[0.65rem] font-normal opacity-70">{touch(s)}</span>
            </span>
          {/if}
          {#if s.damage}
            <span class="inline-flex items-baseline gap-1">
              {#if damageText(s)}
                <span use:rollable={{ title: `${spellName(s)} damage`, roll: () => rollSpellDamage(s) }}>{damageText(s)}</span>
              {:else}
                <span class="text-accent" title="Not rollable dice; use a form like 1d6 or 2d8+3">{s.damage}</span>
              {/if}
              {#if s.damageType}<span class="text-[0.65rem] font-normal opacity-70">{s.damageType}</span>{/if}
            </span>
          {/if}
          {#if buffToAdd(s)}
            {@const buff = buffToAdd(s)!}
            <button type="button" class="text-xs font-normal underline opacity-70 hover:opacity-100 print:hidden" title="Copy {buff.name}'s bonuses in as a macro (Core tab)" onclick={() => makeMacro(buff)}>+ Macro</button>
          {/if}
          {#if editing}
          <button
            type="button"
            class="text-xs font-normal underline opacity-70 hover:opacity-100 print:hidden"
            aria-expanded={!!rollEditor[s.id]}
            aria-label="{rollEditor[s.id] ? 'Done with' : 'Set up'} {spellName(s)} attack and damage rolls"
            onclick={() => (rollEditor[s.id] = !rollEditor[s.id])}>{rollEditor[s.id] ? 'Done' : s.attack !== 'none' || s.damage ? 'Edit' : '+ Roll'}</button
          >
          {/if}
        </div>
        {#if editing && rollEditor[s.id]}
          <div class="mt-1 flex min-w-56 flex-wrap items-end gap-x-2 gap-y-1 print:hidden">
            <Field label="Attack" class="w-28">
              <Select
                bind:value={s.attack}
                options={[
                  { value: 'none' as const, label: 'None' },
                  { value: 'ranged' as const, label: 'Ranged touch' },
                  { value: 'melee' as const, label: 'Melee touch' },
                ]}
                aria-label="Spell attack"
              />
            </Field>
            {#if s.attack !== 'none'}<Field label="Atk misc" class="w-14"><NumInput bind:value={s.attackMisc} signed aria-label="Spell attack misc" /></Field>{/if}
            <Field label="Damage" class="w-20"><input bind:value={s.damage} placeholder="1d6" aria-label="Spell damage dice" /></Field>
            <Field label="Type" class="w-20"><input bind:value={s.damageType} placeholder="fire" aria-label="Spell damage type" /></Field>
            <Field label="Dmg misc" class="w-14"><NumInput bind:value={s.damageBonus} signed aria-label="Spell damage misc" /></Field>
            <Field label="+/level" class="w-14" ><NumInput bind:value={s.damageBonusPerLevel} signed aria-label="Damage bonus per caster level" /></Field>
            <Field label="Max CL" class="w-14"><NumInput bind:value={s.damageMax} aria-label="Caster level cap for per-level damage (0 for none)" /></Field>
            <label class="mb-1 inline-flex items-center gap-1 text-xs" title="Roll the dice once per caster level (fireball: 1d6 per level, max 10)">
              <input type="checkbox" bind:checked={s.damageDicePerLevel} /> Dice/level
            </label>
          </div>
        {/if}
      </td>
      <td data-label="Notes" class="min-w-56 align-middle"><textarea use:keepSize={`${s.id}:notes`} rows="1" class="w-full" bind:value={s.notes} aria-label="Notes"></textarea></td>
    {/snippet}
    {#snippet tools()}
      <DbPicker
        kind="spells"
        label={domain ? `Find ${ORD[lvl]}-level domain spell` : `Find ${ORD[lvl]}-level ${className} spell`}
        filter={domain ? (sp) => Object.values(sp.levels).includes(lvl) : classKey ? (sp) => sp.levels[classKey] === lvl : undefined}
        onpick={(sp) => addFromDb(sp, lvl, domain)}
      >
        {#snippet detail(sp)}{sp.school}{sp.summary ? ` — ${sp.summary}` : ''}{/snippet}
      </DbPicker>
    {/snippet}
  </DynamicTable>
{/snippet}

<Section id={spellSectionId(b)} title={title} editable>
  {#snippet actions()}
    <button
      type="button"
      class="head-btn"
      title="Reset slots and spells used"
      onclick={() => {
        b.slotsUsed = b.slotsUsed.map(() => 0);
        b.spells.forEach((s) => (s.used = 0));
      }}>Rest</button
    >
  {/snippet}
  {#snippet editActions()}
    <button type="button" class="head-btn" title="Remove this spellcasting section" onclick={() => removeSpellBlock(c, b.id)}>Remove</button>
  {/snippet}
  {#snippet info()}
    <p>Linked spell tables fill in slots by class level (or by caster level for "Other"); Manual lets you enter slots for every level. Use Edit to change the class, table or details; add more spellcasting sections from Settings.</p>
    <p><strong>Per day</strong> = base slots + bonus spells from a high ability score + misc. Cantrips and orisons (level 0) can be cast any number of times; Prepared shows how many you can prepare.</p>
    <p><strong>Rolls</strong>: in Edit mode, use + Roll on a spell to give it a touch attack (BAB, Str or Dex, size and your attack bonuses) and damage dice. Tick Dice/level for spells that roll dice per caster level (fireball: 1d6, max CL 10), or use +/level for a flat bonus per level (cure light wounds: 1d8, +1/level, max CL 5). Click the numbers to roll.</p>
    <p><strong>Domain slots</strong> (clerics) add one spell per level that must come from a domain; they're counted separately.</p>
    <p><strong>DC</strong> = 10 + spell level + {b.ability.toUpperCase()} modifier. <strong>Pen</strong> (spell penetration) = caster level + bonuses, rolled against spell resistance. <strong>Cnc</strong> (concentration) = caster level + {b.ability.toUpperCase()} modifier + bonuses.</p>
    <table class="w-full text-sm">
      <thead>
        <tr><th></th><th>Defensive</th><th>Reactionary</th></tr>
      </thead>
      <tbody>
        <tr class="border-t border-ink/20">
          <th class="opacity-100">Check DC</th>
          <td>15 + (2 × spell level)</td>
          <td>10 + damage taken + spell level</td>
        </tr>
      </tbody>
    </table>
    <InfoTips tips={TIPS} />
  {/snippet}
  <EditMode>
  {#snippet children(editing)}
  <!-- Slot table on the left on wide screens and paper; below the info on phones. -->
  <div class="grid items-start gap-2 lg:grid-cols-[auto_minmax(0,1fr)] print:grid-cols-[auto_minmax(0,1fr)]">
    <div class="flex min-w-0 flex-col gap-2">
      {#if editing}
        <div class="flex flex-wrap items-end gap-2 print:hidden">
          <Field label="Class" class="w-36">
            <Select class="font-semibold" bind:value={b.classId} options={classOptions(c.classes, { value: null, label: 'Other' })} aria-label="Class" />
          </Field>
          {#if !b.classId}<Field label="Label" class="w-32"><input bind:value={b.label} placeholder="e.g. Racial" aria-label="Label" /></Field>{/if}
          <Field label="Casting" class="w-32">
            <Select bind:value={b.kind} options={opts(['prepared', 'spontaneous'] as const)} aria-label="Casting" />
          </Field>
          <Field label="Ability" class="w-20">
            <Select bind:value={b.ability} options={ABILITY_OPTIONS} aria-label="Ability" />
          </Field>
          <Field label="Spell table" class="w-56">
            <Select bind:value={b.table} options={[{ value: '', label: 'Manual' }, ...SPELL_TABLES.map((t) => ({ value: t.id, label: t.name }))]} aria-label="Spell table" />
          </Field>
        </div>
      {/if}

      <div class="flex flex-wrap items-start gap-2">
        <div class="flex w-16 flex-col gap-0.5">
          {#if b.classId}
            <div class="stat" title="Class level{b.classId && app.d.castingLevels[b.classId] !== app.d.classLevels[b.classId] ? ` ${app.d.classLevels[b.classId]} + ${app.d.castingLevels[b.classId] - app.d.classLevels[b.classId]} prestige` : ''} + misc + caster level bonuses">
              <div class="stat-value" use:rollable={{ title: 'Caster level check', subtitle: title, bonus: d?.casterLevel ?? 0, parts: [{ source: 'Caster level', value: d?.casterLevel ?? 0 }] }}>{d?.casterLevel ?? 0}</div>
              <div class="field-label">CL</div>
            </div>
          {:else}
            <!-- No class: the base caster level is entered directly (it also picks the spell table row). -->
            <div class="stat" title="Caster level{d && d.casterLevel !== b.casterLevel ? ` (${d.casterLevel} with misc and bonuses)` : ''}">
              <NumInput class="stat-value h-7 w-full border-transparent bg-transparent" bind:value={b.casterLevel} aria-label="Caster level" />
              <div class="field-label">CL</div>
            </div>
          {/if}
          <Field label="Misc" class="text-center print:hidden"><NumInput class="h-6" bind:value={b.casterLevelMisc} signed aria-label="Caster level misc" /></Field>
        </div>
        <div class="flex w-16 flex-col gap-0.5">
          <div class="stat" title="Caster level + {b.ability.toUpperCase()} modifier + misc + concentration bonuses">
            <div class="stat-value" use:rollable={{ title: 'Concentration', subtitle: title, bonus: d?.concentration ?? 0, parts: d ? partsOf(d.concentrationBreakdown) : [], tip: d ? tipLines(breakdown(d.concentrationBreakdown), notesTip(castNotes(['cl', 'concentration']))) : undefined }}>{fmt(d?.concentration ?? 0)}{@render mark(['cl', 'concentration'])}</div>
            <div class="field-label">Cnc</div>
          </div>
          <Field label="Misc" class="text-center print:hidden"><NumInput class="h-6" bind:value={b.concentrationMisc} signed aria-label="Concentration misc" /></Field>
        </div>
        <div class="flex w-16 flex-col gap-0.5">
          <div class="stat" title="Caster level + misc + spell penetration bonuses, vs spell resistance">
            <div class="stat-value" use:rollable={{ title: 'Caster level check vs SR', subtitle: title, bonus: d?.spellPen ?? 0, parts: d ? partsOf(d.spellPenBreakdown) : [], tip: d ? tipLines(breakdown(d.spellPenBreakdown), notesTip(castNotes(['cl', 'spell.pen']))) : undefined }}>{fmt(d?.spellPen ?? 0)}{@render mark(['cl', 'spell.pen'])}</div>
            <div class="field-label">Pen</div>
          </div>
          <Field label="Misc" class="text-center print:hidden"><NumInput class="h-6" bind:value={b.spellPenMisc} signed aria-label="Spell penetration misc" /></Field>
        </div>
        <div class="flex flex-col text-sm leading-snug">
          <span class="field-label">Ranges</span>
          <div><span class="field-label">Close</span> {ranges.close} ft</div>
          <div><span class="field-label">Medium</span> {ranges.medium} ft</div>
          <div><span class="field-label">Long</span> {ranges.long} ft</div>
        </div>
      </div>

      <NoteList keys={['spell.pen', 'cl', 'concentration', 'spell.dc']} placeholder="+2 to overcome spell resistance" />

      <div class="flex flex-wrap items-center gap-2">
        {#if editing}
          <label class="inline-flex h-6 items-center gap-1 text-xs print:hidden" title="One extra domain spell slot per spell level (clerics)">
            <input type="checkbox" bind:checked={b.domainSlot} /> Domain slots
          </label>
        {/if}
        {#each b.details as det, i (det.id)}
          {#if editing}
            <span class="chip">
              <input class="chip-input text-xs font-semibold uppercase" bind:value={det.label} aria-label="Detail label" />
              <input class="chip-input" bind:value={det.value} placeholder="value" aria-label="{det.label} value" />
              <button type="button" class="print:hidden" aria-label="Remove {det.label}" onclick={() => b.details.splice(i, 1)}>×</button>
            </span>
          {:else}
            <span class="chip"><span class="text-[0.65rem] font-semibold uppercase opacity-70">{det.label}</span>{det.value}</span>
          {/if}
        {/each}
        {#if editing}
          <button type="button" class="add-btn self-center print:hidden" onclick={addDetails}>+ {suggested.join(', ')}</button>
        {/if}
      </div>
    </div>

    <div class="spell-table-box lg:order-first print:order-first">
  {#if split}
    <!-- Wide screens and paper: levels 0–4 and 5–9 side by side. -->
    <div class="flex items-start gap-3">
      {@render slotTable(levels.filter((l) => l <= 4))}
      {@render slotTable(levels.filter((l) => l > 4))}
    </div>
  {:else}
    {@render slotTable(levels)}
  {/if}
  {#if !manual}
    <button type="button" class="mt-1 text-xs underline opacity-70 hover:opacity-100 print:hidden" onclick={() => (showAll = !showAll)}>
      {showAll ? 'Hide uncastable levels' : 'Show all spell levels'}
    </button>
  {/if}
    </div>
  </div>

  {#each levels.filter((lvl) => manual ? castable(lvl) : true) as lvl (lvl)}
    <div class="flex break-inside-avoid flex-col gap-1 rounded-sm border border-ink/25 p-2">
      <Subsection name="level-{lvl}" title={lvl === 0 ? 'Level 0' : `${ORD[lvl]} level`}>
        {#snippet aside()}
          <span class="font-sans text-[0.65rem] font-normal tracking-normal normal-case opacity-70">
            DC {d?.dcs[lvl]} · {lvl === 0 ? 'at will' : d?.slots[lvl] != null ? `${d.slots[lvl]}/day` : 'not castable'}
          </span>
        {/snippet}
        {@render spellTable(lvl, false, editing)}
        {#if d?.domain[lvl]}
          <div class="field-label mt-1">Domain spell</div>
          {@render spellTable(lvl, true, editing)}
        {/if}
      </Subsection>
    </div>
  {/each}
  {/snippet}
  </EditMode>
</Section>
