<script lang="ts">
  import type { DbAltRaceTrait, DbRaceTrait } from '../../lib/db/types';
  import { ABILITIES, ABILITY_NAMES, type Ability } from '../../lib/model/types';
  import { applyRace, dropAlternate, isAppliedTrait, isSpecialAbilityTrait, raceAbilities, raceBonuses, raceSenses, raceSpecialAbility, raceTrait, replacedTraits, takeAlternate, takenAlternates } from '../../lib/rules/race';
  import { keyShort } from '../../lib/rules/keys';
  import { untrack } from 'svelte';
  import { SvelteSet } from 'svelte/reactivity';
  import { app } from '../../lib/state.svelte';
  import Combobox from '../../lib/ui/Combobox.svelte';
  import Modal from '../../lib/ui/Modal.svelte';
  import Select from '../../lib/ui/Select.svelte';
  import { fmt } from '../../lib/ui/format';
  import { raceDialog } from './raceDialogs.svelte';

  const c = $derived(app.char);
  const r = $derived(raceDialog.find(raceDialog.name));
  let query = $state('');
  /** Pick-one races: the ability getting +2. Starts from what the sheet already has. */
  let choice = $state<Ability | null>(null);

  $effect(() => {
    if (!raceDialog.open) return;
    query = raceDialog.name;
    choice = ABILITIES.find((a) => c.abilities[a].racial === 2) ?? null;
  });

  const mods = $derived(r ? raceAbilities(r, choice) : null);
  /** Alternate traits on the sheet, and the standard traits they replace. */
  const taken = $derived(r ? takenAlternates(c, r) : []);
  const replaced = $derived(replacedTraits(taken));
  const modText = (m: Partial<Record<Ability, number>>) =>
    ABILITIES.filter((a) => m[a])
      .map((a) => `${fmt(m[a]!)} ${a.toUpperCase()}`)
      .join(', ') || 'none';

  /** What applying would change on the sheet: [label, now, after]. */
  const changes = $derived.by(() => {
    if (!r || !mods) return [];
    const rows: [string, string, string][] = [];
    const now = modText(Object.fromEntries(ABILITIES.map((a) => [a, c.abilities[a].racial])));
    rows.push(['Racial ability modifiers', now, modText(mods)]);
    if (c.info.race !== r.name) rows.push(['Race', c.info.race || '—', r.name]);
    if (c.info.size !== r.size) rows.push(['Size', c.info.size, r.size]);
    if (r.speeds.land && c.speeds.base !== r.speeds.land) rows.push(['Speed', `${c.speeds.base} ft`, `${r.speeds.land} ft`]);
    for (const [mode, v] of Object.entries(r.speeds)) {
      if (mode === 'land') continue;
      const have = c.speeds.other.find((s) => s.mode === mode)?.value ?? 0;
      if (have !== v) rows.push([`${mode[0].toUpperCase()}${mode.slice(1)} speed`, have ? `${have} ft` : '—', `${v} ft`]);
    }
    if (c.naturalArmor !== r.naturalArmor) rows.push(['Natural armor', fmt(c.naturalArmor), fmt(r.naturalArmor)]);
    const want = raceBonuses(r, replaced);
    const bonusText = (bs: { key: string; value: number; type: string }[]) => bs.map((b) => `${fmt(b.value)} ${b.type} ${keyShort(b.key).replace(/^skill\./, '')}`).join(', ');
    const sameBonus = (a: { key: string; value: number; type: string }, b: { key: string; value: number; type: string }) => a.key === b.key && a.value === b.value && a.type === b.type;
    const have = c.bonuses.filter((x) => x.source === r.name && want.some((b) => sameBonus(b, x)));
    // Rows from bonuses of traits given up for an alternate.
    const stale = c.bonuses.filter((x) => x.source === r.name && r.bonuses.some((b) => sameBonus(b, x)) && !want.some((b) => sameBonus(b, x)));
    if (have.length < want.length || stale.length) rows.push(['Racial bonuses', stale.length ? bonusText(stale) : '', bonusText(want) || 'none']);
    const senseText = (s: { name: string; range: number }) => (s.range ? `${s.name} ${s.range} ft` : s.name);
    const sameSense = (a: { name: string }, b: { name: string }) => a.name.toLowerCase() === b.name.toLowerCase();
    const newSenses = raceSenses(r, replaced).filter((s) => !c.senses.some((x) => sameSense(x, s) && x.range >= s.range));
    const goneSenses = raceSenses(r).filter((s) => !raceSenses(r, replaced).some((x) => sameSense(x, s)) && c.senses.some((x) => sameSense(x, s)));
    if (newSenses.length || goneSenses.length) rows.push(['Senses', '', [...newSenses.map((s) => `+ ${senseText(s)}`), ...goneSenses.map((s) => `− ${s.name}`)].join(', ')]);
    const newLangs = r.languages.filter((l) => !c.info.languages.some((x) => x.toLowerCase() === l.toLowerCase()));
    if (newLangs.length) rows.push(['Languages', '', `+ ${newLangs.join(', ')}`]);
    // The ability row only counts as a change when it differs.
    return rows.filter((x) => x[1] !== x[2]);
  });

  function apply() {
    if (!r) return;
    applyRace(c, r, choice, raceDialog.find(c.info.race), replaced);
    app.notify(`${r.name} applied to the sheet`);
  }

  // --- Traits ---------------------------------------------------------------
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const inTraits = (t: DbRaceTrait) => c.traits.some((x) => x.kind === 'racial' && same(x.name, t.name));
  const inSpecial = (t: DbRaceTrait) => c.specialAbilities.some((x) => same(x.name, t.name));
  const onSheet = (t: DbRaceTrait) => inTraits(t) || inSpecial(t);
  const addTrait = (t: DbRaceTrait) => !inTraits(t) && c.traits.push(raceTrait(t));
  const addSpecial = (t: DbRaceTrait) => r && !inSpecial(t) && c.specialAbilities.push(raceSpecialAbility(t, r.name));

  const STANDARD = 'Standard Racial Traits';
  const groups = $derived.by(() => {
    const out = new Map<string, DbRaceTrait[]>();
    for (const t of r?.traits ?? []) out.set(t.group, [...(out.get(t.group) ?? []), t]);
    return [...out];
  });
  /** "Add all" covers the trait groups below the standard ones (size, speed and so on are Sheet changes). */
  const addable = $derived((r?.traits ?? []).filter((t) => t.group !== STANDARD && !isAppliedTrait(t) && !onSheet(t) && !replaced.has(t.name)));
  function addAll() {
    const n = addable.length;
    for (const t of addable) (isSpecialAbilityTrait(t) ? addSpecial : addTrait)(t);
    app.notify(`Added ${n} racial trait${n === 1 ? '' : 's'}`);
  }

  // --- Alternate racial traits ----------------------------------------------
  // Cards toggle a selection; confirming swaps the sheet's alternates to match it.
  const alternates = $derived(r?.alternates ?? []);
  const selected = new SvelteSet<string>();
  $effect(() => {
    if (!raceDialog.open || !r) return;
    const race = r;
    untrack(() => {
      selected.clear();
      for (const a of takenAlternates(c, race)) selected.add(a.name);
    });
  });
  const isTaken = (a: DbAltRaceTrait) => taken.includes(a);
  /** Selected alternates that give up a trait this one also replaces. */
  const clashes = (a: DbAltRaceTrait) => alternates.filter((x) => x !== a && selected.has(x.name) && x.replaces.some((n) => a.replaces.includes(n)));
  function toggle(a: DbAltRaceTrait) {
    if (selected.has(a.name)) return selected.delete(a.name);
    // A trait can only be given up once: picking this one unpicks those it clashes with.
    for (const x of clashes(a)) selected.delete(x.name);
    selected.add(a.name);
  }
  const toAdd = $derived(alternates.filter((a) => selected.has(a.name) && !isTaken(a)));
  const toDrop = $derived(taken.filter((a) => !selected.has(a.name)));
  /** Standard traits a selected alternate replaces, and by which. */
  const replacedBy = (name: string) => alternates.filter((a) => selected.has(a.name) && a.replaces.includes(name));
  function confirmAlternates() {
    if (!r) return;
    for (const a of toDrop) dropAlternate(c, a);
    const removed = toAdd.flatMap((a) => takeAlternate(c, r, a));
    const parts = [toAdd.length && `added ${toAdd.map((a) => a.name).join(', ')}`, (toDrop.length || removed.length) && `removed ${[...toDrop.map((a) => a.name), ...removed].join(', ')}`].filter(Boolean);
    app.notify(`Alternate traits: ${parts.join('; ')}`);
  }
  let altFilter = $state('');
  $effect(() => {
    if (raceDialog.open) altFilter = '';
  });
  const shownAlts = $derived.by(() => {
    const q = altFilter.trim().toLowerCase();
    return q ? alternates.filter((a) => selected.has(a.name) || [a.name, ...a.replaces].some((x) => x.toLowerCase().includes(q))) : alternates;
  });

  const RACE_OPTIONS = $derived([
    ...raceDialog.races.filter((x) => x.core).map((x) => ({ value: x.name, group: 'Core races', title: x.summary })),
    ...raceDialog.races.filter((x) => !x.core).map((x) => ({ value: x.name, group: 'Other races', title: x.summary })),
  ]);
</script>

<Modal bind:open={raceDialog.open} title={r ? r.name : 'Race'} subtitle={r?.summary} width="max-w-3xl">
  <div class="flex flex-wrap items-end gap-2">
    <label class="field w-56">
      <Combobox
        bind:value={query}
        options={RACE_OPTIONS}
        placeholder="Find a race"
        aria-label="Race to show"
        oncommit={(v) => {
          if (raceDialog.find(v)) raceDialog.name = raceDialog.find(v)!.name;
        }}
      />
      <span class="field-label">Race</span>
    </label>
    {#if r}<p class="text-xs opacity-70">{r.type} · {r.size} · {Object.entries(r.speeds).map(([m, v]) => (m === 'land' ? `${v} ft` : `${m} ${v} ft`)).join(', ')}{r.darkvision ? ` · darkvision ${r.darkvision} ft` : ''} · {r.source}</p>{/if}
  </div>

  {#if !r}
    <p class="text-sm italic opacity-70">Pick a race to see its traits and copy them onto the sheet. Homebrew races can still be typed into the Race field.</p>
  {:else}
    <section class="flex flex-col gap-2 rounded-sm border border-ink/30 p-2">
      <div class="flex flex-wrap items-center gap-2">
        <h3 class="subhead">Sheet changes</h3>
        <span class="flex-1"></span>
        {#if r.flexible}
          <label class="inline-flex items-center gap-1 text-sm" class:text-accent={!choice}>
            +2 to
            <Select class="h-7 w-32" bind:value={choice} options={[{ value: null, label: 'Choose…' }, ...ABILITIES.map((a) => ({ value: a, label: ABILITY_NAMES[a] }))]} aria-label="Ability score getting the racial +2" />
          </label>
        {/if}
        {#if changes.length}
          <button type="button" class="btn" onclick={apply} title={r.flexible && !choice ? 'Applies everything else; choose the +2 to fill in the ability' : undefined}>Apply to sheet</button>
        {:else if !(r.flexible && !choice)}
          <span class="text-xs opacity-70">The sheet matches ✓</span>
        {/if}
      </div>
      {#if r.flexible && !choice}
        <p class="text-sm text-accent">{r.name}s get +2 to one ability score of the player's choice. Choose it above, or enter it in the Racial column of Ability Scores.</p>
      {/if}
      {#if changes.length}
        <table class="text-sm">
          <tbody>
            {#each changes as [label, now, after] (label)}
              <tr class="border-b border-ink/10">
                <th class="py-0.5 pr-3 text-left font-semibold">{label}</th>
                <td class="py-0.5 pr-2 opacity-60">{now}</td>
                <td class="py-0.5">{now ? '→ ' : ''}{after}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      {/if}
    </section>

    <section class="flex flex-col gap-2">
      <h3 class="subhead">Racial traits</h3>
      {#each groups as [group, traits] (group)}
        <!-- The standard traits are mostly what Sheet changes already shows, so they start folded. -->
        <details class="flex flex-col gap-1" open={group !== STANDARD}>
          <summary class="field-label mb-1">{group}{group === STANDARD ? ` (${traits.length}) · covered by Sheet changes` : ''}</summary>
          <div class="flex flex-col gap-1">
            {#each traits as t (t.name)}
              {@const by = replacedBy(t.name)}
              {@const gone = by.some(isTaken)}
              <div class="rounded-sm border border-ink/15 px-2 py-1 text-sm">
                <div class="flex flex-wrap items-baseline gap-2">
                  <strong class={{ 'line-through opacity-60': gone }}>{t.name}</strong>
                  <span class="flex-1"></span>
                  {#if by.length}
                    <span class="text-xs text-accent">{gone ? 'Replaced' : 'To be replaced'} by {by.map((a) => a.name).join(', ')}</span>
                  {:else if isAppliedTrait(t)}
                    <span class="text-xs opacity-60">Covered by Sheet changes</span>
                  {:else}
                    {#if inTraits(t)}<span class="text-xs opacity-60">In Traits ✓</span>{:else}<button type="button" class="text-xs underline opacity-80 hover:opacity-100" onclick={() => addTrait(t)}>+ Traits</button>{/if}
                    {#if inSpecial(t)}<span class="text-xs opacity-60">In Special Abilities ✓</span>{:else}<button type="button" class={['text-xs underline hover:opacity-100', isSpecialAbilityTrait(t) ? 'font-semibold opacity-100' : 'opacity-60']} title="Tracked with uses per day on the Core tab" onclick={() => addSpecial(t)}>+ Special Abilities</button>{/if}
                  {/if}
                </div>
                <p class={['whitespace-pre-line', gone ? 'opacity-50' : 'opacity-80']}>{t.text}</p>
              </div>
            {/each}
          </div>
        </details>
      {/each}
      {#if addable.length}
        <div class="flex flex-wrap items-center justify-end gap-2">
          <span class="text-xs opacity-70">Limited-use abilities go to Special Abilities, the rest to Traits.</span>
          <button type="button" class="btn" onclick={addAll}>Add {addable.length} trait{addable.length === 1 ? '' : 's'} to the sheet</button>
        </div>
      {/if}
    </section>

    {#if alternates.length}
      <section class="flex flex-col gap-2" aria-labelledby="alt-traits-head">
        <div class="flex flex-wrap items-center gap-2">
          <h3 id="alt-traits-head" class="subhead">Alternate racial traits ({alternates.length})</h3>
          <span class="flex-1"></span>
          {#if alternates.length > 6}
            <input class="w-72 max-w-full text-sm" type="search" bind:value={altFilter} placeholder="Filter by name or what it replaces" aria-label="Filter alternate racial traits" />
          {/if}
        </div>
        <p class="text-xs opacity-70">Select the ones you want, then confirm. Each replaces the standard traits it lists, which come off the sheet; Sheet changes then drops any bonuses or senses they gave.</p>
        <div class="flex flex-col gap-1">
          {#each shownAlts as a, i (a.name)}
            {@const on = selected.has(a.name)}
            {@const clash = on ? [] : clashes(a)}
            <button
              type="button"
              aria-pressed={on}
              aria-label={a.name}
              aria-describedby="alt-{i}-replaces alt-{i}-text"
              class={['alt-card rounded-sm border px-2 py-1 text-left text-sm transition-colors', on ? 'border-accent bg-accent/10 ring-1 ring-accent' : 'border-ink/15 hover:border-ink/40 hover:bg-ink/5']}
              onclick={() => toggle(a)}
            >
              <span class="flex flex-wrap items-baseline gap-2">
                <span class={['inline-flex size-4 shrink-0 items-center justify-center self-center rounded-full border text-[0.65rem]', on ? 'border-accent bg-accent text-white' : 'border-ink/40']} aria-hidden="true">{on ? '✓' : ''}</span>
                <strong>{a.name}</strong>
                <span id="alt-{i}-replaces" class="text-xs opacity-70">Replaces {a.replaces.join(', ')}</span>
                <span class="flex-1"></span>
                {#if on && isTaken(a)}<span class="text-xs opacity-70">On the sheet</span>{/if}
                {#if clash.length}<span class="text-xs opacity-60" title="Both give up the same standard trait; selecting this one deselects the other">Instead of {clash.map((x) => x.name).join(', ')}</span>{/if}
              </span>
              <span id="alt-{i}-text" class="block text-xs whitespace-pre-line opacity-80">{a.text}</span>
              {#if a.source}<span class="block text-[0.65rem] opacity-50">{a.source}</span>{/if}
            </button>
          {:else}
            <p class="text-sm italic opacity-60">No alternate traits match.</p>
          {/each}
        </div>
        {#if toAdd.length || toDrop.length}
          <div class="sticky bottom-0 flex flex-wrap items-center justify-end gap-2 border-t border-ink/20 bg-paper py-2">
            <span class="text-sm">
              {#if toAdd.length}Add {toAdd.map((a) => a.name).join(', ')}{/if}{#if toAdd.length && toDrop.length}; {/if}{#if toDrop.length}remove {toDrop.map((a) => a.name).join(', ')}{/if}
            </span>
            <button type="button" class="btn" onclick={() => { selected.clear(); for (const a of taken) selected.add(a.name); }}>Reset</button>
            <button type="button" class="btn-primary" onclick={confirmAlternates}>Confirm alternate traits</button>
          </div>
        {/if}
      </section>
    {/if}
  {/if}

  {#snippet footer()}
    <p class="text-xs opacity-60">Applying copies the race onto the sheet; edit anything afterwards as usual. Bonuses that only apply sometimes (against poison, giants or fear) stay in the trait text, as does everything an alternate trait grants.</p>
  {/snippet}
</Modal>
