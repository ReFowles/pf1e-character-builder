<script lang="ts">
  import { make } from '../model/defaults';
  import { BONUS_TYPES } from '../model/types';
  import { app } from '../state.svelte';
  import { KEY_LABELS, keyShort } from '../rules/keys';
  import NumInput from './NumInput.svelte';
  import { fmt } from './format';
  import { useSection } from './sectionContext';
  import Select, { opts } from './Select.svelte';
  import Subsection from './Subsection.svelte';

  interface Props {
    /** Keys this list shows; the first is used for new entries. */
    keys: string[];
    label?: string;
    /** Names for keys outside the fixed key list (a character's own skills). */
    labels?: Record<string, string>;
    /** Example source shown in empty source fields. */
    placeholder?: string;
  }
  let { keys, label = 'Misc bonuses', labels = {}, placeholder = 'Source' }: Props = $props();
  const keyOptions = $derived(keys.map((k) => ({ value: k, label: labels[k] ?? keyShort(k), title: KEY_LABELS[k] ?? labels[k] })));
  const section = useSection();
  const rows = $derived(app.char.bonuses.filter((b) => keys.includes(b.key)));
  /** Bonuses from worn items and active macros: shown here, changed where they come from. */
  const sourced = $derived(app.d.sourcedBonuses.filter((b) => keys.includes(b.key)));

  function remove(id: string) {
    const i = app.char.bonuses.findIndex((b) => b.id === id);
    if (i >= 0) app.char.bonuses.splice(i, 1);
  }
</script>

<!-- Column labels, so the columns are clear even when the list is split into two or three. Same widths as the rows below. -->
{#snippet heads(cls: string)}
  <div class={['field-label flex flex-nowrap items-center gap-1', cls]} aria-hidden="true">
    <span class="w-11 shrink-0">Bonus</span>
    {#if keys.length > 1}<span class="w-20 shrink-0">Applies to</span>{/if}
    <span class="w-24 shrink-0">Type</span>
    <span class="min-w-0 flex-1">Source</span>
    {#if section.editing}<span class="size-6 shrink-0"></span>{/if}
  </div>
{/snippet}

{#if rows.length || sourced.length || section.editing}
  <Subsection plain name="bonuses" title={label} class={['text-sm', { 'print:hidden': rows.length === 0 && sourced.length === 0 }]} bodyClass={[section.editing ? 'flex flex-col gap-1' : 'grid grid-cols-1 gap-x-6 gap-y-1 @2xl:grid-cols-2 @5xl:grid-cols-3 *:min-w-0']}>
    {#snippet actions()}
      {#if section.editing}
        <button type="button" class="icon-btn print:hidden" aria-label="Add {label}" onclick={() => app.char.bonuses.push({ ...make.bonus(), key: keys[0] })}>＋</button>
      {/if}
    {/snippet}
    {#if rows.length + sourced.length}
      <!-- One label row per column of the list: a second and third only when the list is that wide and long. -->
      {@render heads('')}
      {#if !section.editing}
        {@render heads(rows.length + sourced.length > 1 ? 'hidden @2xl:flex' : 'hidden')}
        {@render heads(rows.length + sourced.length > 2 ? 'hidden @5xl:flex' : 'hidden')}
      {/if}
    {/if}
    {#each sourced as b, i (i)}
      <!-- Read-only: an item's effect (edit it in Equipment) or an active macro (switch it off in Macros). -->
      <div class="flex flex-nowrap items-center gap-1 opacity-80" title={b.origin === 'item' ? 'From a worn item; change it in Equipment' : 'From an active macro; switch it off in Macros'}>
        <span class="w-11 shrink-0 font-bold tabular-nums">{fmt(b.value)}</span>
        {#if keys.length > 1}<span class="w-20 shrink-0 truncate">{labels[b.key] ?? keyShort(b.key)}</span>{/if}
        <span class="w-24 shrink-0 truncate capitalize">{b.type}</span>
        <span class="min-w-0 flex-1 truncate">{b.source}</span>
        <span class="chip shrink-0 text-[0.6rem] uppercase">{b.origin}</span>
      </div>
    {/each}
    {#each rows as b (b.id)}
      <!-- One row that never wraps: the source field gives way first, the ✕ stays at the end. -->
      <div class="flex flex-nowrap items-center gap-1">
        <NumInput class="w-11 shrink-0" bind:value={b.value} signed aria-label="Bonus value" />
        {#if keys.length > 1}
          <Select class="w-20 shrink-0" bind:value={b.key} options={keyOptions} aria-label="Applies to" />
        {/if}
        <Select class="w-24 shrink-0" bind:value={b.type} options={opts(BONUS_TYPES)} aria-label="Bonus type" />
        <input class="min-w-0 flex-1" bind:value={b.source} {placeholder} aria-label="Source" />
        {#if section.editing}
          <button type="button" class="icon-btn shrink-0 text-accent print:hidden" aria-label="Remove bonus" onclick={() => remove(b.id)}>✕</button>
        {/if}
      </div>
    {/each}
  </Subsection>
{/if}
