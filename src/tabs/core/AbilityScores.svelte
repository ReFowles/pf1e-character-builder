<script lang="ts">
  import { ABILITIES, BONUS_TYPES, type BonusType } from '../../lib/model/types';
  import { app } from '../../lib/state.svelte';
  import Section from '../../lib/ui/Section.svelte';
  import InfoTips from '../../lib/ui/InfoTips.svelte';
  import NumInput from '../../lib/ui/NumInput.svelte';
  import AbilityTable from '../../lib/ui/AbilityTable.svelte';
  import Select from '../../lib/ui/Select.svelte';
  import EditMode from '../../lib/ui/EditMode.svelte';
  import { POINT_BUY_MAX, POINT_BUY_MIN } from '../../lib/rules/pointBuy';
  import BreakdownList from '../../lib/ui/BreakdownList.svelte';
  import BonusList from '../../lib/ui/BonusList.svelte';
  import { isPickOneRace } from '../../lib/rules/race';
  import { raceDialog } from './raceDialogs.svelte';

  const PARTS = ['base', 'racial', 'level'] as const;
  const HEAD: Partial<Record<(typeof PARTS)[number], string>> = { level: 'lvl' };
  const colName = (t: BonusType) => (t === 'untyped' ? 'misc' : t);
  const typeOptions = $derived(
    BONUS_TYPES.filter((t) => !app.char.abilityColumns.includes(t)).map((t) => ({ value: t, label: t === 'untyped' ? 'Misc' : t[0].toUpperCase() + t.slice(1) })),
  );
  let adding = $state<BonusType | ''>('');
  function addColumn(t: BonusType | '') {
    if (t) app.char.abilityColumns.push(t);
    adding = '';
  }
  function removeColumn(t: BonusType) {
    app.char.abilityColumns = app.char.abilityColumns.filter((c) => c !== t);
    for (const a of ABILITIES) delete app.char.abilities[a].extra[t];
  }
  const inc = $derived(app.d.abilityIncreases);
  const pb = $derived(app.d.pointBuy);
  /** Humans, half-elves and half-orcs choose their +2; flag it until one ability has a racial bonus. */
  const needsRacialPick = $derived(isPickOneRace(app.char.info.race) && !ABILITIES.some((a) => app.char.abilities[a].racial > 0));

  /** The hover tooltips of this section, spelled out for the ℹ popover (phones have no hover). */
  const TIPS = [
    ['Level column', 'Level-up increases (+1 at 4th, 8th, 12th, 16th and 20th level).'],
    ['± column', 'A temporary change to the score: damage, drain, enhancement or anything short-term.'],
    ['Point cost', 'With point buy on, the small "N pt" under a base score is what that score costs.'],
  ] as const;
</script>

<Section id="abilities" editable>
  {#snippet info()}
    <BreakdownList items={ABILITIES.map((a) => ({ label: a.toUpperCase(), total: app.d.abilities[a].breakdown, signed: false }))} />
    <p>Temp columns show scores including temporary changes, active macros and conditions. Enter damage, drain or short-term changes in the ± column; use Edit to change base, racial, level-up (+1 at 4th, 8th, 12th, 16th and 20th level), and any extra columns you add (misc, enhancement, inherent…).</p>
    <InfoTips tips={TIPS} />
  {/snippet}
  {#if needsRacialPick}
    <p class="rounded-sm border border-accent/50 bg-accent/10 px-2 py-1 text-sm print:hidden">
      {app.char.info.race.trim()}s get +2 to one ability score of your choice.
      <button type="button" class="underline" onclick={() => raceDialog.show(app.char.info.race)}>Choose it</button>, or enter it in the Racial column in Edit.
    </p>
  {/if}
  <AbilityTable abilities={app.d.abilities} scores={app.char.abilities} roll />
  <EditMode>{#snippet children(editing)}
  {#if editing}
    <div class="overflow-x-auto print:hidden">
      {#if app.char.pointBuy.enabled}
        <p class={['mb-2 text-sm font-bold tabular-nums', pb.remaining < 0 && 'text-accent']}>Point buy: {pb.spent}/{app.char.pointBuy.budget} points ({pb.remaining} left)</p>
      {/if}
      <table class="w-full text-sm">
        <thead>
          <tr>
            <th></th>
            {#each PARTS as p (p)}<th class="text-center" title={p === 'level' ? 'Level-up increases (+1 at 4th, 8th, 12th, 16th and 20th level)' : undefined}>{HEAD[p] ?? p}</th>{/each}
            {#each app.char.abilityColumns as t (t)}
              <th class="text-center">
                <span class="inline-flex items-center gap-0.5">{colName(t)}<button type="button" class="icon-btn size-5 text-accent" aria-label="Remove {colName(t)} column" onclick={() => removeColumn(t)}>✕</button></span>
              </th>
            {/each}
            {#if typeOptions.length}
              <th class="text-center">
                <Select class="w-24" value={adding} options={[{ value: '', label: '＋ Column' }, ...typeOptions]} onchange={(v) => addColumn(v as BonusType | '')} aria-label="Add column" />
              </th>
            {/if}
          </tr>
        </thead>
        <tbody>
          {#each ABILITIES as a (a)}
            <tr>
              <th>{a.toUpperCase()}</th>
              {#each PARTS as p (p)}
                <td>
                  {#if p === 'base' && app.char.pointBuy.enabled}
                    <div class="flex items-center gap-0.5">
                      <button type="button" class="icon-btn size-6 shrink-0" aria-label="Decrease {a} base" disabled={app.char.abilities[a].base <= POINT_BUY_MIN} onclick={() => app.char.abilities[a].base--}>−</button>
                      <NumInput bind:value={app.char.abilities[a][p]} aria-label="{a} {p}" />
                      <button type="button" class="icon-btn size-6 shrink-0" aria-label="Increase {a} base" disabled={app.char.abilities[a].base >= POINT_BUY_MAX} onclick={() => app.char.abilities[a].base++}>+</button>
                    </div>
                  {:else}
                    <NumInput bind:value={app.char.abilities[a][p]} aria-label="{a} {p}" />
                  {/if}
                  {#if p === 'base' && app.char.pointBuy.enabled}<div class="text-center text-xs opacity-70" title="Point cost">{pb.costs[a]} pt</div>{/if}
                </td>
              {/each}
              {#each app.char.abilityColumns as t (t)}
                <td><NumInput bind:value={() => app.char.abilities[a].extra[t] ?? 0, (v) => (app.char.abilities[a].extra[t] = v)} aria-label="{a} {colName(t)}" /></td>
              {/each}
            </tr>
          {/each}
        </tbody>
      </table>
      <p class={['text-xs', inc.used > inc.expected ? 'text-accent' : 'opacity-70']}>Level-up increases used: {inc.used}/{inc.expected}</p>
    </div>
  {/if}
  {/snippet}</EditMode>
  <BonusList keys={ABILITIES.map((a) => `ability.${a}`)} label="Ability bonuses" placeholder="Source (e.g. Belt of giant strength)" />
</Section>
