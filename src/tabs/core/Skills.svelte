<script lang="ts">
  import { partsOf } from '../../lib/dice/roll';
  import { rollable } from '../../lib/dice/rollable';
  import { moveItem } from '../../lib/arrays';
  import { make } from '../../lib/model/defaults';
  import type { SkillEntry } from '../../lib/model/types';
  import { app } from '../../lib/state.svelte';
  import { isClassSkill } from '../../lib/rules/skills';
  import type { SkillDerived } from '../../lib/rules/derive';
  import { skillKeys } from '../../lib/rules/keys';
  import Section from '../../lib/ui/Section.svelte';
  import NumInput from '../../lib/ui/NumInput.svelte';
  import BonusList from '../../lib/ui/BonusList.svelte';
  import NoteList from '../../lib/ui/NoteList.svelte';
  import BreakdownList from '../../lib/ui/BreakdownList.svelte';
  import EditMode from '../../lib/ui/EditMode.svelte';
  import Subsection from '../../lib/ui/Subsection.svelte';
  import { sortable } from '../../lib/ui/sortable';
  import { breakdown, fmt, notesTip, plusNotation, tipLines } from '../../lib/ui/format';
  import InfoTips from '../../lib/ui/InfoTips.svelte';

  const c = $derived(app.char);
  // Keys follow the current skill list (Craft (alchemy)…); bonus rows on a key no longer listed still show.
  const skillKeyDefs = $derived(skillKeys(c.skills));
  // Ranks to spend take bonuses too: a house rule, a trait, a background pool of a different size.
  const rankKeyDefs = $derived([{ key: 'skillRanks', label: 'Ranks to spend' }, ...(c.backgroundSkills ? [{ key: 'skillRanks.background', label: 'Background ranks' }] : [])]);
  const skillKeyLabels = $derived(Object.fromEntries([...skillKeyDefs, ...rankKeyDefs].map((k) => [k.key, k.label])));
  const bonusSkillKeys = $derived([
    ...skillKeyDefs.map((k) => k.key),
    ...rankKeyDefs.map((k) => k.key),
    ...new Set(c.bonuses.filter((b) => b.key.startsWith('skill') && !(b.key in skillKeyLabels)).map((b) => b.key)),
  ]);
  // Notes can sit on a skill key the list no longer has (a race's Knowledge); keep those visible too.
  const noteSkillKeys = $derived([
    ...skillKeyDefs.map((k) => k.key),
    ...new Set(c.situational.filter((n) => n.key.startsWith('skill') && !(n.key in skillKeyLabels)).map((n) => n.key)),
  ]);
  const ranks = $derived(app.d.skillRanks);

  /** Favorites in the user's order; any not yet in favoriteOrder go last. */
  const favorites = $derived.by(() => {
    const favs = c.skills.filter((s) => s.favorite);
    const pos = new Map(c.favoriteOrder.map((id, i) => [id, i]));
    return favs.sort((a, b) => (pos.get(a.id) ?? 1e9) - (pos.get(b.id) ?? 1e9));
  });
  const allMiscZero = $derived(c.skills.every((s) => !s.misc));

  function toggleFavorite(e: SkillEntry) {
    e.favorite = !e.favorite;
    c.favoriteOrder = e.favorite ? [...c.favoriteOrder.filter((id) => id !== e.id), e.id] : c.favoriteOrder.filter((id) => id !== e.id);
  }

  function moveFavorite(from: number, to: number) {
    const ids = favorites.map((f) => f.id);
    moveItem(ids, from, to);
    c.favoriteOrder = ids;
  }

  function addSubtype(e: SkillEntry) {
    // Insert after the last row of the same skill.
    const last = c.skills.findLastIndex((s) => s.skill === e.skill);
    c.skills.splice(last + 1, 0, make.skill(e.skill, ''));
  }

  function removeRow(e: SkillEntry) {
    c.skills.splice(c.skills.indexOf(e), 1);
    c.favoriteOrder = c.favoriteOrder.filter((id) => id !== e.id);
  }

  function toggleClassSkill(e: SkillEntry, checked: boolean) {
    const fromClass = isClassSkill(app.d.classSkills, e.skill, e.subtype);
    // Store an override only when it differs from the class list.
    if (checked === fromClass) delete e.classSkill;
    else e.classSkill = checked;
  }

  const skillTip = (sd: SkillDerived) => tipLines(breakdown(sd.breakdown), ...sd.extraDice.map((x) => `${plusNotation(x.notation)} ${x.label}`), notesTip(sd.notes)) ?? '';
  const siblings = (e: SkillEntry) => c.skills.filter((s) => s.skill === e.skill).length;
  const isLastOfSkill = (e: SkillEntry) => c.skills.findLast((s) => s.skill === e.skill) === e;
</script>

{#snippet row(e: SkillEntry, i: number, inFavorites: boolean, editing: boolean)}
  {@const sd = app.d.skills[e.id]}
  {#if sd}
    <tr class={[{ 'opacity-50': sd.unusable, 'print:hidden': !inFavorites && e.favorite }]} data-sort-index={inFavorites ? i : undefined}>
      {#if inFavorites && editing}
        <td class="w-4 print:hidden">
          <span class="cursor-grab touch-none px-0.5 opacity-40 select-none hover:opacity-80" data-sort-handle title="Drag to reorder" aria-hidden="true">⋮⋮</span>
        </td>
      {/if}
      <td class="w-5 text-center">
        <button
          type="button"
          class={['text-base leading-none', e.favorite ? 'text-gold' : 'opacity-30 print:hidden']}
          aria-pressed={e.favorite}
          aria-label="{e.favorite ? 'Unfavorite' : 'Favorite'} {sd.label}"
          onclick={() => toggleFavorite(e)}>★</button
        >
      </td>
      <td class="w-5 text-center">
        <input type="checkbox" class="align-middle" aria-label="{sd.label} is a class skill" checked={sd.classSkill} onchange={(ev) => toggleClassSkill(e, ev.currentTarget.checked)} />
      </td>
      <td class="w-full">
        <div class="flex items-center gap-1">
          <span class="whitespace-nowrap max-sm:text-sm" use:rollable={{ title: sd.label, bonus: sd.total, parts: partsOf(sd.breakdown), extras: sd.extraDice, tip: skillTip(sd) }}>
            {sd.def.name}{#if sd.def.trainedOnly}<sup title="Trained only" class="ml-0.5 font-bold text-accent">T</sup>{/if}{#if sd.def.acp}<sup title="Armor check penalty applies" class="ml-0.5">*</sup>{/if}{#if sd.background}<sup title="Background skill: takes background ranks" class="ml-0.5 opacity-70">B</sup>{/if}
          </span>
          {#if sd.def.multi}
            {#if inFavorites}
              <span class="truncate text-sm">({e.subtype})</span>
            {:else}
              <input class="h-6 w-full min-w-12 flex-1 text-sm" bind:value={e.subtype} placeholder="type" aria-label="{sd.def.name} type" />
            {/if}
          {/if}
        </div>
      </td>
      <td class="text-center text-xs uppercase opacity-60">{sd.def.ability}</td>
      <td class="text-center font-bold whitespace-nowrap tabular-nums" title={skillTip(sd)}><span use:rollable={{ title: sd.label, bonus: sd.total, parts: partsOf(sd.breakdown), extras: sd.extraDice, tip: skillTip(sd) }}>{fmt(sd.total)}</span>{#if sd.notes.length}<sup class="text-[0.6rem] font-normal opacity-60" aria-label="has situational notes">†</sup>{/if}{#each sd.extraDice as x, j (j)}<span class="ml-0.5 text-[0.6rem] font-normal opacity-70">{plusNotation(x.notation)}</span>{/each}</td>
      <td class="w-9"><NumInput class="h-6" bind:value={e.ranks} aria-label="{sd.label} ranks" /></td>
      <td class={['w-9', { 'print:hidden': allMiscZero }]}><NumInput class="h-6" bind:value={e.misc} signed aria-label="{sd.label} misc" /></td>
      {#if editing}
        <td class="w-12 whitespace-nowrap print:hidden">
          {#if inFavorites}
            <button type="button" class="icon-btn size-5" aria-label="Move {sd.label} up" disabled={i === 0} onclick={() => moveFavorite(i, i - 1)}>↑</button>
            <button type="button" class="icon-btn size-5" aria-label="Move {sd.label} down" disabled={i === favorites.length - 1} onclick={() => moveFavorite(i, i + 1)}>↓</button>
          {:else if sd.def.multi && siblings(e) > 1}
            <button type="button" class="icon-btn size-5 text-accent" aria-label="Remove {sd.label}" onclick={() => removeRow(e)}>✕</button>
          {/if}
        </td>
      {/if}
    </tr>
    {#if editing && sd.def.multi && !inFavorites && isLastOfSkill(e)}
      <tr class="print:hidden">
        <td colspan="9" class="py-0 pl-12">
          <button type="button" class="text-xs underline opacity-70 hover:opacity-100" onclick={() => addSubtype(e)}>+ another {sd.def.name}</button>
        </td>
      </tr>
    {/if}
  {/if}
{/snippet}

{#snippet head(inFavorites: boolean, editing: boolean)}
  <thead>
    <tr>
      {#if inFavorites && editing}<th class="print:hidden"><span class="sr-only">Reorder</span></th>{/if}
      <th title="Favorite"><span class="sr-only">Favorite</span>★</th>
      <th title="Class skill">CS</th>
      <th>Skill</th>
      <th class="text-center">Abil</th>
      <th class="text-center">Total</th>
      <th class="text-center">Ranks</th>
      <th class={['text-center', { 'print:hidden': allMiscZero }]}>Misc</th>
      {#if editing}<th class="print:hidden"></th>{/if}
    </tr>
  </thead>
{/snippet}

<Section id="skills" editable>
  {#snippet actions()}
    <span class="text-xs tabular-nums">
      <span class:text-gold={ranks.spent > ranks.available} title={tipLines('Ranks spent / available', breakdown(ranks.breakdown))}>{ranks.spent}/{ranks.available} ranks</span>{#if ranks.background}<span title={tipLines('Background ranks spent / available', breakdown(ranks.background.breakdown))}>&nbsp;· {ranks.background.spent}/{ranks.background.available} background</span>{/if}
    </span>
  {/snippet}
  {#snippet info()}
    <p>Total = ranks + ability modifier + 3 for a class skill with at least one rank + size (Fly, Stealth) + armor check penalty ({app.d.acp}) where marked * + bonuses.</p>
    <p>A small +1d6 beside a total is a die an active macro adds to that check (Inspiration); it's rolled with the check.</p>
    <p><span class="font-bold text-accent">T</span> skills need at least one rank. In Edit mode, drag ⋮⋮ (or use the arrows) to reorder favorites.</p>
    <InfoTips tips={[
      ['Bonus lines from a macro or item', 'Lines under a stat that come from an active macro can be switched off in Macros; lines from a worn item are changed in Equipment.'],
      ['Situational bonuses', 'Bonuses that only apply sometimes are shown beside their stat (†), never added to the total.'],
      ['T', 'Trained only: the skill can only be used with at least one rank.'],
      ['*', 'Armor check penalty applies to this skill.'],
      ['†', 'The skill has situational bonuses (e.g. +2 vs fear from a macro); they show in its breakdown but are never added to the total.'],
      ['★', 'Favorite: pins the skill to the sheet.'],
      ['CS', 'Class skill.'],
      ['⋮⋮', 'Drag to reorder favorites.'],
      ['ranks spent / available', 'Ranks you have put into skills against the ranks your levels give you. Turns gold when you have spent more than you have. To change the number available (a house rule, a trait), add a bonus under Skill bonuses in Edit mode and set Applies to → Ranks to spend.'],
      ['background / B', 'With the Background Skills rule on (Settings → Rules), every level gives 2 more ranks that only background skills (B) can take. Ranks in those skills use the background ranks first, then ordinary ones. Applies to → Background ranks changes how many there are.'],
      ['Skill total', 'The full breakdown of the total (ranks, ability, class skill, bonuses) appears in the lists below.'],
    ]} />
    <BreakdownList
      items={[{ label: 'Ranks to spend', total: ranks.breakdown, signed: false }, ...(ranks.background ? [{ label: 'Background ranks to spend', total: ranks.background.breakdown, signed: false }] : [])]}
    />
    <BreakdownList
      items={c.skills
        .map((s) => ({ s, sd: app.d.skills[s.id] }))
        .filter(({ s, sd }) => sd && (s.favorite || s.ranks > 0 || sd.breakdown.parts.some((p) => p.key !== 'skill')))
        .map(({ sd }) => sd)
        .map((sd) => ({ label: sd.label, total: sd.breakdown }))}
    />
  {/snippet}
  <EditMode>
    {#snippet children(editing)}
      {#if favorites.length}
        <Subsection name="favorites" title="Favorites">
          <table class="dyn-table keep-table skills-table">
            {@render head(true, editing)}
            <tbody use:sortable={{ onmove: moveFavorite }}>
              {#each favorites as e, i (e.id)}{@render row(e, i, true, editing)}{/each}
            </tbody>
          </table>
        </Subsection>
      {/if}
      <Subsection name="all" title="All skills" class="mt-1">
        <table class="dyn-table keep-table skills-table">
          {@render head(false, editing)}
          <tbody>
            {#each c.skills as e, i (e.id)}{@render row(e, i, false, editing)}{/each}
            <tr class="print-row hidden print:table-row">{#each { length: allMiscZero ? 6 : 7 }, i (i)}<td></td>{/each}</tr>
          </tbody>
        </table>
      </Subsection>
      <p class="text-[0.65rem] opacity-60">
        <sup class="font-bold text-accent">T</sup> trained only · <sup>*</sup> armor check penalty ({app.d.acp}){#if c.backgroundSkills} · <sup>B</sup> background skill{/if} · class skills with ranks get +3
      </p>
      <div class="print:hidden"><BonusList keys={bonusSkillKeys} labels={skillKeyLabels} label="Skill bonuses" placeholder="Source (e.g. Skill Focus)" /></div>
      <NoteList keys={noteSkillKeys} labels={skillKeyLabels} placeholder="+2 in dim light" />
    {/snippet}
  </EditMode>
</Section>
