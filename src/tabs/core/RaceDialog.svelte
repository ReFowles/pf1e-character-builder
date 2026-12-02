<script lang="ts">
  import type { DbAltRaceTrait, DbRaceTrait } from '../../lib/db/types';
  import { ABILITIES, ABILITY_NAMES, type Ability } from '../../lib/model/types';
  import { addRacialTrait, applyRace, dropAlternate, isAppliedTrait, raceAbilities, raceBonuses, raceNotes, raceSenses, removeRacialTrait, replacedTraits, takeAlternate, takenAlternates, traitSpecialAbilities } from '../../lib/rules/race';
  import { keyShort } from '../../lib/rules/keys';
  import { untrack } from 'svelte';
  import { SvelteSet } from 'svelte/reactivity';
  import { app } from '../../lib/state.svelte';
  import Combobox from '../../lib/ui/Combobox.svelte';
  import Modal from '../../lib/ui/Modal.svelte';
  import InfoTips from '../../lib/ui/InfoTips.svelte';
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
    const wantNotes = raceNotes(r, replaced);
    const haveNotes = c.situational.filter((n) => same(n.source, r.name));
    const noteKey = (n: { key: string; text: string }) => `${n.key}\u0000${n.text}`;
    if (wantNotes.length !== haveNotes.length || wantNotes.some((n) => !haveNotes.some((x) => noteKey(x) === noteKey(n))))
      rows.push(['Situational notes', haveNotes.length ? `${haveNotes.length}` : '', wantNotes.map((n) => `${n.text} (${keyShort(n.key)})`).join('; ') || 'none']);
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
  // Racial traits always go in Traits; their spells and limited-use powers also get Special Abilities.
  const onSheet = (t: DbRaceTrait) => c.traits.some((x) => x.kind === 'racial' && same(x.name, t.name));
  /** What a trait adds to Abilities & Consumables, for the card hint. */
  const specialsOf = (t: { name: string; text: string; spells?: DbRaceTrait['spells'] }) => (r ? traitSpecialAbilities(t, r.name) : []);

  const STANDARD = 'Standard Racial Traits';
  const groups = $derived.by(() => {
    const out = new Map<string, DbRaceTrait[]>();
    for (const t of r?.traits ?? []) out.set(t.group, [...(out.get(t.group) ?? []), t]);
    return [...out];
  });
  /** Standard traits you can pick; size, speed and the rest are Sheet changes. */
  const pickable = $derived((r?.traits ?? []).filter((t) => !isAppliedTrait(t)));
  const alternates = $derived(r?.alternates ?? []);
  const isTaken = (a: DbAltRaceTrait) => taken.includes(a);

  // Every trait is a card. Standard ones start selected, alternates start as the sheet has them;
  // confirming makes the sheet's racial traits match.
  const picked = new SvelteSet<string>();
  $effect(() => {
    if (!raceDialog.open || !r) return;
    const race = r;
    untrack(() => {
      picked.clear();
      const have = takenAlternates(c, race);
      const gone = replacedTraits(have);
      for (const t of race.traits.filter((t) => !isAppliedTrait(t))) if (!gone.has(t.name)) picked.add(t.name);
      for (const a of have) picked.add(a.name);
    });
  });
  const pickedAlts = () => alternates.filter((a) => picked.has(a.name));
  /** Picked alternates that give up this standard trait. */
  const replacedBy = (name: string) => pickedAlts().filter((a) => a.replaces.includes(name));
  /** Picked alternates that give up a trait this one also replaces. */
  const clashes = (a: DbAltRaceTrait) => pickedAlts().filter((x) => x !== a && x.replaces.some((n) => a.replaces.includes(n)));
  function toggleStandard(t: DbRaceTrait) {
    if (picked.has(t.name)) return picked.delete(t.name);
    // A replaced trait comes back by unpicking whatever replaces it.
    for (const a of replacedBy(t.name)) picked.delete(a.name);
    picked.add(t.name);
  }
  function toggleAlternate(a: DbAltRaceTrait) {
    if (picked.has(a.name)) {
      picked.delete(a.name);
      // Traits it was replacing return, unless another pick still replaces them.
      for (const t of pickable) if (a.replaces.includes(t.name) && !replacedBy(t.name).length) picked.add(t.name);
      return;
    }
    for (const x of clashes(a)) picked.delete(x.name);
    picked.add(a.name);
    for (const n of a.replaces) picked.delete(n);
  }
  const addStandard = $derived(pickable.filter((t) => picked.has(t.name) && !onSheet(t)));
  const dropStandard = $derived(pickable.filter((t) => !picked.has(t.name) && onSheet(t)));
  const addAlts = $derived(alternates.filter((a) => picked.has(a.name) && !isTaken(a)));
  const dropAlts = $derived(taken.filter((a) => !picked.has(a.name)));
  const adding = $derived(addStandard.length + addAlts.length);
  const removing = $derived(dropStandard.length + dropAlts.length);
  const changeLabel = $derived(removing ? `Update the sheet (+${adding}, −${removing})` : `Add ${adding} trait${adding === 1 ? '' : 's'} to the sheet`);
  function confirmTraits() {
    if (!r) return;
    for (const a of dropAlts) dropAlternate(c, r.name, a);
    for (const a of addAlts) takeAlternate(c, r, a);
    for (const t of dropStandard) removeRacialTrait(c, r.name, t);
    for (const t of addStandard) addRacialTrait(c, r.name, t);
    app.notify(`Racial traits: ${[adding && `added ${adding}`, removing && `removed ${removing}`].filter(Boolean).join(', ')}`);
  }
  let altFilter = $state('');
  $effect(() => {
    if (raceDialog.open) altFilter = '';
  });
  const shownAlts = $derived.by(() => {
    const q = altFilter.trim().toLowerCase();
    return q ? alternates.filter((a) => picked.has(a.name) || [a.name, ...a.replaces].some((x) => x.toLowerCase().includes(q))) : alternates;
  });

  const RACE_OPTIONS = $derived([
    ...raceDialog.races.filter((x) => x.core).map((x) => ({ value: x.name, group: 'Core races', title: x.summary })),
    ...raceDialog.races.filter((x) => !x.core).map((x) => ({ value: x.name, group: 'Other races', title: x.summary })),
  ]);
</script>

<!-- A selectable trait: click to pick it for the sheet. `note` is a status on the right; `replaces` a line after the name. -->
{#snippet card(name: string, text: string, source: string, on: boolean, toggle: () => void, onSheet: boolean, note: string, replaces: string, adds: string[] = [])}
  <button
    type="button"
    aria-pressed={on}
    aria-label={name}
    class={['rounded-sm border px-2 py-1 text-left text-sm transition-colors', on ? 'border-accent bg-accent/10 ring-1 ring-accent' : 'border-ink/15 hover:border-ink/40 hover:bg-ink/5']}
    onclick={toggle}
  >
    <span class="flex flex-wrap items-baseline gap-2">
      <span class={['inline-flex size-4 shrink-0 items-center justify-center self-center rounded-full border text-[0.65rem]', on ? 'border-accent bg-accent text-white' : 'border-ink/40']} aria-hidden="true">{on ? '✓' : ''}</span>
      <strong>{name}</strong>
      {#if replaces}<span class="text-xs opacity-70">{replaces}</span>{/if}
      <span class="flex-1"></span>
      {#if note}<span class="text-xs opacity-70">{note}</span>{/if}
      {#if onSheet}<span class="text-xs opacity-70">On the sheet</span>{/if}
    </span>
    <span class={['block text-xs whitespace-pre-line', on ? 'opacity-80' : 'opacity-60']}>{text}</span>
    {#if adds.length}<span class="block text-xs opacity-70">Also adds to Abilities & Consumables: {adds.join(', ')}</span>{/if}
    {#if source}<span class="block text-[0.65rem] opacity-50">{source}</span>{/if}
  </button>
{/snippet}

<Modal bind:open={raceDialog.open} title={r ? r.name : 'Race'} subtitle={r?.summary} width="max-w-3xl">
  {#snippet info()}
    <p>Look up a race's traits and copy them onto the sheet. Nothing changes until you press Apply to sheet. Homebrew races can still be typed into the Race field on the sheet.</p>
    <InfoTips
      tips={[
        ['Race', 'Search the bundled races. Picking one shows its type, size, speeds, darkvision and source.'],
        ['+2 to', 'For races with a flexible bonus (human, half-elf, half-orc): pick the ability that gets the racial +2.'],
        ['Apply to sheet', 'Copies the race onto the sheet: ability modifiers, size, speed and traits. For a flexible race with no ability chosen yet it applies everything else; choose the +2 afterwards to fill in the ability (or enter it in the Racial column of Ability Scores). When the sheet already matches, the button gives way to a note saying so.'],
      ]}
    />
  {/snippet}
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
              <tr class="border-b border-ink/10 last:border-b-0">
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
      <p class="text-xs opacity-70">Select the traits to put on the sheet. Choosing an alternate takes the standard traits it replaces off the list.</p>
      {#each groups as [group, traits] (group)}
        <!-- The standard traits are mostly what Sheet changes already shows, so they start folded. -->
        <details class="flex flex-col gap-1" open={group !== STANDARD}>
          <summary class="field-label mb-1">{group}{group === STANDARD ? ` (${traits.length})` : ''}</summary>
          <div class="flex flex-col gap-1">
            {#each traits as t (t.name)}
              {#if isAppliedTrait(t)}
                <div class="rounded-sm border border-ink/15 px-2 py-1 text-sm">
                  <div class="flex flex-wrap items-baseline gap-2">
                    <strong>{t.name}</strong>
                    <span class="flex-1"></span>
                    <span class="text-xs opacity-60">Covered by Sheet changes</span>
                  </div>
                  <p class="whitespace-pre-line opacity-80">{t.text}</p>
                </div>
              {:else}
                {@const by = replacedBy(t.name)}
                {@render card(t.name, t.text, '', picked.has(t.name), () => toggleStandard(t), onSheet(t), by.length ? `Replaced by ${by.map((a) => a.name).join(', ')}` : '', '', specialsOf(t).map((x) => x.name))}
              {/if}
            {/each}
          </div>
        </details>
      {/each}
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
        <div class="flex flex-col gap-1">
          {#each shownAlts as a (a.name)}
            {@const clash = picked.has(a.name) ? [] : clashes(a)}
            {@render card(a.name, a.text, a.source, picked.has(a.name), () => toggleAlternate(a), isTaken(a), clash.length ? `Instead of ${clash.map((x) => x.name).join(', ')}` : '', `Replaces ${a.replaces.join(', ')}`, specialsOf(a).map((x) => x.name))}
          {:else}
            <p class="text-sm italic opacity-60">No alternate traits match.</p>
          {/each}
        </div>
      </section>
    {/if}
  {/if}

  {#snippet footer()}
    <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
      <p class="min-w-48 flex-1 text-xs opacity-60">Applying copies the race onto the sheet. Every trait goes in Traits; spell-like abilities and limited-use powers also get their own entries in Abilities & Consumables. Bonuses that only apply sometimes ("+4 dodge vs giants") become situational notes beside their stat, never added to it. Everything an alternate grants stays in its trait text.</p>
      {#if r}
        <button type="button" class="btn-primary" disabled={!adding && !removing} onclick={confirmTraits}>{changeLabel}</button>
      {/if}
    </div>
  {/snippet}
</Modal>
