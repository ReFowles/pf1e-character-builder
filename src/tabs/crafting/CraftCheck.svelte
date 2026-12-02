<script lang="ts">
  import { make } from '../../lib/model/defaults';
  import { BASE_SPEED, CRAFT_PRESETS, stepsDc, suggestedSteps } from '../../lib/rules/crafting';
  import { moveItem } from '../../lib/arrays';
  import { app } from '../../lib/state.svelte';
  import { rollable } from '../../lib/dice/rollable';
  import { partsOf } from '../../lib/dice/roll';
  import BonusList from '../../lib/ui/BonusList.svelte';
  import EditMode from '../../lib/ui/EditMode.svelte';
  import EditHint from '../../lib/ui/EditHint.svelte';
  import InfoTips from '../../lib/ui/InfoTips.svelte';
  import NoteList from '../../lib/ui/NoteList.svelte';
  import NumInput from '../../lib/ui/NumInput.svelte';
  import Section from '../../lib/ui/Section.svelte';
  import Select from '../../lib/ui/Select.svelte';
  import Subsection from '../../lib/ui/Subsection.svelte';
  import { breakdown, fmt, gp } from '../../lib/ui/format';
  import { sortable } from '../../lib/ui/sortable';
  import { checkFor, craftSkills, pace, skillFor, skillLabel } from './craftState.svelte';

  const c = $derived(app.char);
  const steps = $derived(c.crafting.steps);
  const skill = $derived(skillFor());
  const check = $derived(checkFor());
  const speed = $derived(pace());
  const skillOptions = $derived(craftSkills().map((s) => ({ value: s.id, label: skillLabel(s.id) })));
  const presetTip = (label: string) => CRAFT_PRESETS.find((p) => p.label.toLowerCase() === label.trim().toLowerCase())?.summary;

  function addSuggested() {
    const more = suggestedSteps(c);
    if (!more.length) return app.notify('The common steps are all in the list already.');
    steps.push(...more);
    const on = more.filter((s) => s.enabled).map((s) => s.label);
    app.notify(on.length ? `Added ${more.length} steps; switched on from your sheet: ${on.join(', ')}.` : `Added ${more.length} steps, all switched off: tick the ones you use.`);
  }

  const TIPS = [
    ['Skill', 'The skill rolled to craft: Spellcraft for most magic items, or a Craft or Profession skill. A project can name its own.'],
    ['Check', 'The skill plus any crafting-only bonuses, stacked by type. Click it to roll.'],
    ['Take 10', 'What the check comes to if you take 10, as you usually can when crafting.'],
    ['Per 8 hours', 'Market price worked in a day on a magic item: 1,000 gp, changed by the steps below in order.'],
    ['Steps', 'Each step adds gp or multiplies the pace so far, top to bottom, so their order matters. The pace after each step is shown at its end. Untick a step to leave it out.'],
    ['DC (step)', 'What the step does to the check DC while it is on: working faster is +5.'],
    ['+ Common steps', 'Adds working faster, a favored class bonus, Arcane Builder, Mythic Crafter, Crafting Mastery and Cooperative Crafting. Ones found on your sheet by name come switched on.'],
    ['Crafting bonuses', 'Bonuses that apply only to crafting checks (a valet familiar, aid another). Spells such as Crafter\'s Fortune work as macros on the "craft.check" key.'],
  ] as const;
</script>

<Section id="crafting" editable>
  {#snippet info()}
    <p>Works out the check to craft an item and how fast the work goes. A magic item takes one check, usually Spellcraft, against DC 5 + its caster level (+5 for each prerequisite you lack). The work covers 1,000 gp of its market price per 8-hour day; raising the DC by 5 doubles that.</p>
    <p>Feats, discoveries and mythic abilities add to the pace or multiply it. List them under Speed in the order your table applies them: adding before doubling gives more than doubling before adding.</p>
    <InfoTips tips={TIPS} />
  {/snippet}
  <EditMode>
    {#snippet children(editing)}
      <div class="flex flex-wrap items-stretch gap-1.5">
        <div class="stat" title={breakdown(check)}>
          <div class="stat-value" use:rollable={{ title: `Crafting check (${skillLabel(skill?.id)})`, bonus: check.total, parts: partsOf(check), tip: breakdown(check) }}>{fmt(check.total)}</div>
          <div class="field-label">Check</div>
        </div>
        <div class="stat" title="10 + the check">
          <div class="stat-value">{10 + check.total}</div>
          <div class="field-label">Take 10</div>
        </div>
        <div class="stat" title="Market price worked per 8-hour day on a magic item">
          <div class="stat-value">{speed.total.toLocaleString()}</div>
          <div class="field-label">gp per 8 hours</div>
        </div>
        {#if stepsDc(steps)}
          <div class="stat" title="Added to every magic item's DC by the steps that are on">
            <div class="stat-value">{fmt(stepsDc(steps))}</div>
            <div class="field-label">DC</div>
          </div>
        {/if}
        <label class="field min-w-40 flex-1 self-end">
          {#if skillOptions.length}
            <Select bind:value={() => skill?.id ?? '', (v) => (c.crafting.skillId = v)} options={skillOptions} aria-label="Crafting skill" />
          {:else}
            <span class="text-sm italic opacity-70">Add Spellcraft or a Craft skill in Skills.</span>
          {/if}
          <span class="field-label">Skill</span>
        </label>
      </div>

      <Subsection name="breakdown" plain title="Check breakdown" defaultOpen={false}>
        <ul class="text-sm">
          {#each check.parts as p, i (i)}
            <li class={['flex gap-2', { 'line-through opacity-50': !p.applied }]} title={p.applied ? undefined : 'Does not stack with a larger bonus of the same type'}>
              <span class="w-10 shrink-0 text-right font-semibold tabular-nums">{fmt(p.value)}</span>
              <span class="min-w-0 flex-1">{p.source}{p.type !== 'untyped' ? ` (${p.type})` : ''}</span>
            </li>
          {:else}
            <li class="italic opacity-60">Nothing adds to the check yet.</li>
          {/each}
        </ul>
      </Subsection>

      <Subsection name="speed" title="Speed">
        <ol class="flex flex-col text-sm" use:sortable={{ onmove: (from, to) => moveItem(steps, from, to) }} aria-label="Speed steps">
          <li class="flex items-center gap-2 border-b border-ink/10 py-1">
            <span class="min-w-0 flex-1">Base pace</span>
            <span class="font-semibold tabular-nums">{gp(BASE_SPEED)}</span>
          </li>
          {#each steps as s, i (s.id)}
            <li class={['flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-ink/10 py-1', { 'opacity-50': !s.enabled }]} data-sort-index={editing ? i : undefined}>
              <input type="checkbox" bind:checked={s.enabled} aria-label="Use {s.label || 'step'}" title="Use this step" />
              {#if editing}
                <input class="min-w-24 flex-1" bind:value={s.label} placeholder="Feat or ability" aria-label="Step name" title={presetTip(s.label)} />
                <Select class="w-16 shrink-0" bind:value={s.op} options={[{ value: 'mul' as const, label: '×' }, { value: 'add' as const, label: '+ gp' }]} aria-label="{s.label || 'Step'}: add or multiply" />
                <NumInput class="w-16 shrink-0" bind:value={s.value} aria-label="{s.label || 'Step'} amount" />
                <label class="inline-flex shrink-0 items-center gap-1" title="Added to the check DC while this step is on"><span class="field-label">DC</span><NumInput class="w-11" bind:value={s.dc} signed aria-label="{s.label || 'Step'} DC change" /></label>
              {:else}
                <span class="min-w-0 flex-1" title={presetTip(s.label)}>{s.label || 'Step'}{s.dc ? ` (DC ${fmt(s.dc)})` : ''}</span>
                <span class="shrink-0 tabular-nums opacity-70">{s.op === 'mul' ? `× ${s.value}` : `+ ${s.value.toLocaleString()}`}</span>
              {/if}
              <span class="w-20 shrink-0 text-right font-semibold tabular-nums" title="Pace after this step">{gp(speed.after[s.id] ?? 0)}</span>
              {#if editing}
                <span class="flex shrink-0 items-center">
                  <span class="icon-btn cursor-grab touch-none select-none" data-sort-handle title="Drag to reorder" aria-hidden="true">⠿</span>
                  <button type="button" class="icon-btn" aria-label="Move {s.label || 'step'} up" disabled={i === 0} onclick={() => moveItem(steps, i, i - 1)}>↑</button>
                  <button type="button" class="icon-btn" aria-label="Move {s.label || 'step'} down" disabled={i === steps.length - 1} onclick={() => moveItem(steps, i, i + 1)}>↓</button>
                  <button type="button" class="icon-btn text-accent" aria-label="Remove {s.label || 'step'}" onclick={() => steps.splice(i, 1)}>✕</button>
                </span>
              {/if}
            </li>
          {/each}
          <li class="flex items-center gap-2 py-1 font-bold">
            <span class="min-w-0 flex-1">Per 8 hours</span>
            <span class="tabular-nums">{gp(speed.total)}</span>
          </li>
        </ol>
        {#if !steps.length}<p class="text-sm italic opacity-60 print:hidden">No steps: the base pace applies.<EditHint /></p>{/if}
        {#if editing}
          <div class="flex flex-wrap gap-2 print:hidden">
            <button type="button" class="add-btn" onclick={() => steps.push(make.craftStep())}>+ Step</button>
            <button type="button" class="add-btn" title="Working faster, favored class bonus, Arcane Builder, Mythic Crafter, Crafting Mastery, Cooperative Crafting" onclick={addSuggested}>+ Common steps</button>
          </div>
        {/if}
      </Subsection>

      <div class="print:hidden"><BonusList keys={['craft.check']} label="Crafting bonuses" placeholder="Source (e.g. Valet familiar)" /></div>
      <NoteList keys={['craft.check']} placeholder="+4 Arcane Builder (wondrous items)" />
    {/snippet}
  </EditMode>
</Section>
