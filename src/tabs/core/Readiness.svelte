<script lang="ts">
  import Subsection from '../../lib/ui/Subsection.svelte';
  import { make } from '../../lib/model/defaults';
  import { app } from '../../lib/state.svelte';
  import Section from '../../lib/ui/Section.svelte';
  import NumInput from '../../lib/ui/NumInput.svelte';
  import Stat from '../../lib/ui/Stat.svelte';
  import Field from '../../lib/ui/Field.svelte';
  import FormulaInput from '../../lib/ui/FormulaInput.svelte';
  import DynamicTable from '../../lib/ui/DynamicTable.svelte';
  import BonusList from '../../lib/ui/BonusList.svelte';
  import NoteList from '../../lib/ui/NoteList.svelte';
  import BreakdownList from '../../lib/ui/BreakdownList.svelte';
  import EditMode from '../../lib/ui/EditMode.svelte';
  import Select, { opts } from '../../lib/ui/Select.svelte';
  import Combobox from '../../lib/ui/Combobox.svelte';
  import InfoTips from '../../lib/ui/InfoTips.svelte';

  const c = $derived(app.char);
  const d = $derived(app.d);
  const SPEED_MODES = ['fly', 'swim', 'climb', 'burrow'];
  const MANEUVERABILITY = ['clumsy', 'poor', 'average', 'good', 'perfect'];
  const SENSES = ['Darkvision', 'Low-light vision', 'Blindsense', 'Blindsight', 'Scent', 'Tremorsense', 'Lifesense'];
</script>

{#snippet speeds(editing: boolean)}
  {#each c.speeds.other as s, i (s.id)}
    <div class="stat">
      {#if editing}
        <div class="flex items-center gap-0.5">
          <NumInput class="w-12" bind:value={s.value} aria-label="{s.mode} speed" />
          <button type="button" class="icon-btn text-accent" aria-label="Remove {s.mode} speed" onclick={() => c.speeds.other.splice(i, 1)}>✕</button>
        </div>
        <Select class="w-full text-xs" bind:value={s.mode} options={opts(SPEED_MODES)} aria-label="Movement mode" />
        {#if s.mode === 'fly'}
          <Select class="w-full text-xs" bind:value={s.maneuverability} options={[{ value: '' as const, label: '—' }, ...opts(MANEUVERABILITY)]} aria-label="Fly maneuverability" />
        {/if}
      {:else}
        <div class="stat-value text-2xl">{s.value}<span class="text-xs">ft</span></div>
        <div class="field-label">{s.mode}{s.maneuverability ? ` (${s.maneuverability})` : ''}</div>
      {/if}
    </div>
  {/each}
  {#if editing}
    <button type="button" class="add-btn self-center print:hidden" onclick={() => c.speeds.other.push(make.otherSpeed('fly'))}>+ Speed</button>
  {/if}
{/snippet}

<!-- One box per sense, like the extra speeds; none are shown until there is one. -->
{#snippet senses(editing: boolean)}
  {#each c.senses as s, i (s.id)}
    <div class="stat">
      {#if editing}
        <div class="flex items-center gap-0.5">
          <NumInput class="w-12" bind:value={s.range} aria-label="{s.name || 'Sense'} range in feet" title="Range in feet; 0 for none" />
          <button type="button" class="icon-btn text-accent" aria-label="Remove {s.name || 'sense'}" onclick={() => c.senses.splice(i, 1)}>✕</button>
        </div>
        <Combobox class="w-28 text-xs" bind:value={s.name} suggestions={SENSES} placeholder="Sense" aria-label="Sense" />
      {:else}
        <!-- A sense with no range is a small tick; a two-word name stacks ("Low-light" over "vision") to keep the box narrow. -->
        {#if s.range}
          <div class="stat-value text-2xl">{s.range}<span class="text-xs">ft</span></div>
        {:else}
          <div class="stat-value text-sm" aria-label="Yes">✓</div>
        {/if}
        <div class="field-label text-center leading-tight">{#each s.name.split(' ') as word, wi (wi)}<span class="block whitespace-nowrap">{word}</span>{/each}</div>
      {/if}
    </div>
  {/each}
  {#if editing}
    <button type="button" class="add-btn self-center print:hidden" onclick={() => c.senses.push(make.sense('Darkvision', 60))}>+ Sense</button>
  {/if}
{/snippet}

{#snippet editFields(editing: boolean)}
  {#if editing}
    <div class="flex gap-2 print:hidden">
      <Field label="Base speed" class="w-24"><NumInput bind:value={c.speeds.base} /></Field>
      <Field label="Armored speed" class="w-28">
        <NumInput
          bind:value={c.speeds.armored}
          blankZero
          placeholder="{d.speed.reduced} (auto)"
          aria-label="Armored speed (blank to calculate)"
          title="Speed in medium or heavy armor, or with a medium or heavy load. Leave blank to work it out from base speed ({d.speed.reduced} ft). Never used while nothing slows you."
        />
      </Field>
    </div>
  {/if}
{/snippet}

<Section id="readiness" editable>
  {#snippet info()}
    <BreakdownList items={[{ label: 'Initiative', total: d.init }]} />
    <p>
      <strong>Speed</strong> is your base speed plus speed bonuses.
      Medium or heavy armor, or a medium or heavy load, reduces it (*) to {c.speeds.armored ? `the armored speed set in Edit (${c.speeds.armored} ft)` : `${d.speed.reduced} ft, worked out from base speed; set an armored speed in Edit to override`}.
      {#if d.speed.encumbered}Now slowed by: {d.speed.reason}.{/if}
    </p>
    <p><strong>Senses</strong> (darkvision, scent…) get a box each, like extra speeds; leave the range at 0 for a sense without one. Applying a race from Character Info adds its senses.</p>
    <p><strong>Resources</strong>: Used is what you've spent (− and + adjust it), Current is what's left (max − used). Refill all sets Used back to 0. The maximum can be a formula, e.g. <code>max(1, @wis.mod)</code>.</p>
    <InfoTips tips={[
      ['Bonus lines from a macro or item', 'Lines under a stat that come from an active macro can be switched off in Macros; lines from a worn item are changed in Equipment.'],
      ['Situational bonuses', 'Bonuses that only apply sometimes are shown beside their stat (†), never added to the total.'],
      ['Sense range', 'Range in feet; 0 for none.'],
      ['Armored speed (Edit)', 'Speed in medium or heavy armor, or with a medium or heavy load. Leave blank to work it out from base speed (' + d.speed.reduced + ' ft). Never used while nothing slows you.'],
      ['Speed box', d.speed.encumbered ? 'Reduced by ' + d.speed.reason + '. Base speed ' + c.speeds.base + ' ft.' : 'Base speed plus speed bonuses. When armor or load slows you, it shows the reduced speed and the reason.'],
      ['Refill all', 'Refills every pool to its maximum.'],
      ['Used', 'Uses spent.'],
      ['Current', 'Uses left: max − used.'],
      ['− / +', '− regains one use; + spends one.'],
      ['Pool name', 'The pool\'s notes (if any) show when you hover the name.'],
      ['Maximum', 'When the maximum is a formula, the value shown is its result; the formula is in Edit mode.'],
    ]} />
  {/snippet}
  <div class="flex flex-wrap items-stretch gap-1.5">
    <Stat label="Initiative" value={d.init} size="md" roll notes={d.notes.init} />
    <EditMode>{#snippet children(editing)}{@render senses(editing)}{/snippet}</EditMode>
    <div class="stat" title={d.speed.encumbered ? `Reduced by ${d.speed.reason}. Base speed ${c.speeds.base} ft.` : 'Base speed plus speed bonuses'}>
      <div class="stat-value text-2xl">{d.speed.base}<span class="text-xs">ft</span></div>
      <div class="field-label">Speed{d.speed.encumbered ? '*' : ''}</div>
    </div>
    <EditMode>{#snippet children(editing)}{@render speeds(editing)}{/snippet}</EditMode>
    {#if c.heroPointsRule}
      <div class="stat ml-auto">
        <NumInput class="stat-value w-14 text-lg" bind:value={c.heroPoints} aria-label="Hero points" />
        <div class="field-label">Hero pts</div>
      </div>
    {/if}
  </div>
  <EditMode>{#snippet children(editing)}{@render editFields(editing)}{/snippet}</EditMode>
  <div class="print:hidden"><BonusList keys={['init', 'speed']} label="Initiative / speed bonuses" placeholder="Source (e.g. Fleet)" /></div>
  <NoteList keys={['init']} placeholder="+2 in the first round" />

  <Subsection name="resources" title="Resources" class="mt-1">
  {#snippet actions()}
    <button
      type="button"
      class="font-sans text-xs font-normal tracking-normal normal-case underline opacity-70 hover:opacity-100 print:hidden"
      title="Refill every pool to its maximum"
      onclick={() => c.resources.forEach((r) => (r.used = 0))}>Refill all</button
    >
  {/snippet}
  <EditMode>{#snippet children(editing)}
  <DynamicTable bind:items={c.resources} cols={4} onadd={() => c.resources.push(make.resource())} addLabel="Pool" empty="Grit, Panache, Arcane Pool, Ki, Burn…">
    {#snippet head()}
      <th>Pool</th>
      <th class="text-center" title="Uses spent">Used</th>
      <th class="text-center" title="Uses left: max − used">Current</th>
      <th class="text-center">Max</th>
    {/snippet}
    {#snippet row(r)}
      <td data-label="Pool" class="min-w-20 align-middle"><input class="w-full font-semibold" bind:value={r.name} aria-label="Pool name" title={r.notes} /></td>
      {@const max = d.resources[r.id] ?? r.max}
      <td data-label="Used" class="cell-fit w-24 text-center align-middle">
        <div class="flex items-center">
          <button type="button" class="icon-btn print:hidden" aria-label="Regain one {r.name}" title="Regain one" onclick={() => (r.used = Math.max(0, r.used - 1))}>−</button>
          <NumInput class="font-bold print:invisible" bind:value={r.used} aria-label="{r.name} used" />
          <button type="button" class="icon-btn print:hidden" aria-label="Spend one {r.name}" title="Spend one" onclick={() => (r.used = Math.min(max, r.used + 1))}>+</button>
        </div>
      </td>
      <!-- Plain numbers sit in an input-height box so they line up with the inputs beside them. -->
      <td data-label="Current" class="cell-fit w-14 text-center align-middle font-bold tabular-nums" title="Uses left"><span class="flex h-7 items-center justify-center print:invisible">{max - r.used}</span></td>
      <td data-label="Max" class="cell-fit w-14 text-center align-middle tabular-nums">
        {#if editing}
          <FormulaInput bind:value={r.max} bind:expr={r.maxExpr} result={max} label="{r.name} max" />
        {:else}
          <span class="flex h-7 items-center justify-center" title={r.maxExpr ? `= ${r.maxExpr}` : undefined}>{max}</span>
        {/if}
      </td>
    {/snippet}
  </DynamicTable>
  {/snippet}</EditMode>
  </Subsection>
</Section>
