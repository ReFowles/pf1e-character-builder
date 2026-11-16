<script lang="ts">
  import type { DbAltRaceTrait, DbRaceTrait } from '../../lib/db/types';
  import { ABILITIES, ABILITY_NAMES, type Ability } from '../../lib/model/types';
  import { applyRace, dropAlternate, isAppliedTrait, isSpecialAbilityTrait, raceAbilities, raceBonuses, raceSenses, raceSpecialAbility, raceTrait, replacedTraits, takeAlternate, takenAlternates } from '../../lib/rules/race';
  import { keyShort } from '../../lib/rules/keys';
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

  const groups = $derived.by(() => {
    const out = new Map<string, DbRaceTrait[]>();
    for (const t of r?.traits ?? []) out.set(t.group, [...(out.get(t.group) ?? []), t]);
    return [...out];
  });
  const addable = $derived((r?.traits ?? []).filter((t) => !isAppliedTrait(t) && !onSheet(t) && !replaced.has(t.name)));

  // --- Alternate racial traits ----------------------------------------------
  const alternates = $derived(r?.alternates ?? []);
  /** Alternates listed under each standard trait they replace. */
  const altsFor = (name: string) => alternates.filter((a) => a.replaces.includes(name));
  /** Alternates that replace nothing in the standard list (heritages' "Base Statistics", traits the data doesn't list). */
  const otherAlts = $derived(alternates.filter((a) => !a.replaces.some((x) => r?.traits.some((t) => t.name === x))));
  const isTaken = (a: DbAltRaceTrait) => taken.includes(a);
  const replacedBy = (name: string) => taken.filter((a) => a.replaces.includes(name));
  /** Taken alternates this one can't be combined with: they give up a trait it also needs. */
  const conflicts = (a: DbAltRaceTrait) => taken.filter((x) => x !== a && x.replaces.some((n) => a.replaces.includes(n)));
  function take(a: DbAltRaceTrait) {
    if (!r) return;
    const removed = takeAlternate(c, r, a);
    app.notify(removed.length ? `Took ${a.name}; removed ${removed.join(', ')}` : `Took ${a.name}`);
  }
  function drop(a: DbAltRaceTrait) {
    dropAlternate(c, a);
    app.notify(`Removed ${a.name}`);
  }
  function addAll() {
    const n = addable.length;
    for (const t of addable) (isSpecialAbilityTrait(t) ? addSpecial : addTrait)(t);
    app.notify(`Added ${n} racial trait${n === 1 ? '' : 's'}`);
  }

  const RACE_OPTIONS = $derived([
    ...raceDialog.races.filter((x) => x.core).map((x) => ({ value: x.name, group: 'Core races', title: x.summary })),
    ...raceDialog.races.filter((x) => !x.core).map((x) => ({ value: x.name, group: 'Other races', title: x.summary })),
  ]);
</script>

<!-- One alternate trait; `under` is the standard trait it's listed beneath (left out of "Also replaces"). -->
{#snippet alternate(a: DbAltRaceTrait, under: string | null)}
  {@const clash = conflicts(a)}
  {@const others = a.replaces.filter((x) => x !== under)}
  <div class={['rounded-sm border px-2 py-1', isTaken(a) ? 'border-accent/60 bg-accent/5' : 'border-ink/15']}>
    <div class="flex flex-wrap items-baseline gap-2">
      <strong>{a.name}</strong>
      {#if others.length}<span class="text-xs opacity-70">{under ? 'Also replaces' : 'Replaces'} {others.join(', ')}</span>{/if}
      <span class="flex-1"></span>
      {#if isTaken(a)}
        <span class="text-xs opacity-70">On the sheet ✓</span>
        <button type="button" class="text-xs underline opacity-80 hover:opacity-100" onclick={() => drop(a)}>Remove</button>
      {:else if clash.length}
        <span class="text-xs opacity-60" title="Both give up the same standard trait">Conflicts with {clash.map((x) => x.name).join(', ')}</span>
      {:else}
        <button type="button" class="text-xs font-semibold underline hover:opacity-80" title="Add it to the sheet and remove the traits it replaces" onclick={() => take(a)}>Take</button>
      {/if}
    </div>
    <p class="whitespace-pre-line text-xs opacity-80">{a.text}</p>
    {#if a.source}<p class="text-[0.65rem] opacity-50">{a.source}</p>{/if}
  </div>
{/snippet}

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
      <div class="flex flex-wrap items-center gap-2">
        <h3 class="subhead">Racial traits</h3>
        <span class="flex-1"></span>
        {#if addable.length}<button type="button" class="btn" onclick={addAll} title="Limited-use abilities go to Special Abilities, the rest to Traits">Add all {addable.length} to the sheet</button>{/if}
      </div>
      {#if alternates.length}
        <p class="text-xs opacity-70">Alternate racial traits are listed under the standard trait they replace. Taking one adds it to the sheet and removes what it replaces; Sheet changes then drops any bonuses or senses that came with it.</p>
      {/if}
      {#each groups as [group, traits] (group)}
        <div class="flex flex-col gap-1">
          <div class="field-label">{group}</div>
          {#each traits as t (t.name)}
            {@const by = replacedBy(t.name)}
            {@const alts = altsFor(t.name)}
            <div class="rounded-sm border border-ink/15 px-2 py-1 text-sm">
              <div class="flex flex-wrap items-baseline gap-2">
                <strong class={{ 'line-through opacity-60': by.length }}>{t.name}</strong>
                <span class="flex-1"></span>
                {#if by.length}
                  <span class="text-xs text-accent">Replaced by {by.map((a) => a.name).join(', ')}</span>
                {:else if isAppliedTrait(t)}
                  <span class="text-xs opacity-60">Covered by Sheet changes</span>
                {:else}
                  {#if inTraits(t)}<span class="text-xs opacity-60">In Traits ✓</span>{:else}<button type="button" class="text-xs underline opacity-80 hover:opacity-100" onclick={() => addTrait(t)}>+ Traits</button>{/if}
                  {#if inSpecial(t)}<span class="text-xs opacity-60">In Special Abilities ✓</span>{:else}<button type="button" class={['text-xs underline hover:opacity-100', isSpecialAbilityTrait(t) ? 'font-semibold opacity-100' : 'opacity-60']} title="Tracked with uses per day on the Core tab" onclick={() => addSpecial(t)}>+ Special Abilities</button>{/if}
                {/if}
              </div>
              <p class={['whitespace-pre-line', by.length ? 'opacity-50' : 'opacity-80']}>{t.text}</p>
              {#if alts.length}
                <details class="alt-list mt-1" open={by.length > 0}>
                  <summary class="text-xs font-semibold opacity-80">{alts.length} alternate{alts.length === 1 ? '' : 's'} replace{alts.length === 1 ? 's' : ''} this</summary>
                  <div class="mt-1 flex flex-col gap-1">
                    {#each alts as a (a.name)}{@render alternate(a, t.name)}{/each}
                  </div>
                </details>
              {/if}
            </div>
          {/each}
        </div>
      {/each}
      {#if otherAlts.length}
        <details class="alt-list flex flex-col gap-1" open={otherAlts.some(isTaken)}>
          <summary class="field-label">Other alternate racial traits ({otherAlts.length})</summary>
          <p class="my-1 text-xs opacity-70">These replace traits not in the list above, or the whole set of base statistics (heritages). Check the text for what they change.</p>
          <div class="flex flex-col gap-1">
            {#each otherAlts as a (a.name)}{@render alternate(a, null)}{/each}
          </div>
        </details>
      {/if}
    </section>
  {/if}

  {#snippet footer()}
    <p class="text-xs opacity-60">Applying copies the race onto the sheet; edit anything afterwards as usual. Bonuses that only apply sometimes (against poison, giants or fear) stay in the trait text, as does everything an alternate trait grants.</p>
  {/snippet}
</Modal>
