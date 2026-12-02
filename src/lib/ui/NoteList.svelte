<script lang="ts">
  import { make } from '../model/defaults';
  import { app } from '../state.svelte';
  import { KEY_LABELS, keyShort } from '../rules/keys';
  import { useSection } from './sectionContext';
  import Select from './Select.svelte';
  import Subsection from './Subsection.svelte';

  // Situational notes ("+2 vs fear") for a section's stats: shown beside them and in their
  // tooltips, never added to a total. Active macros' notes show read-only.
  interface Props {
    /** Keys this list shows; the first is used for new entries. */
    keys: string[];
    /** Names for keys outside the fixed key list (a character's own skills). */
    labels?: Record<string, string>;
    /** Example note shown in empty text fields. */
    placeholder?: string;
  }
  let { keys, labels = {}, placeholder = '+2 vs fear' }: Props = $props();
  const label = 'Situational';
  const keyOptions = $derived(keys.map((k) => ({ value: k, label: labels[k] ?? keyShort(k), title: KEY_LABELS[k] ?? labels[k] })));
  const keyName = (k: string) => labels[k] ?? keyShort(k);
  const section = useSection();
  const rows = $derived(app.char.situational.filter((n) => keys.includes(n.key)));
  const fromMacros = $derived(app.d.situational.filter((n) => n.origin === 'macro' && keys.includes(n.key)));
  const shown = $derived(rows.filter((n) => n.text.trim()));

  function remove(id: string) {
    const i = app.char.situational.findIndex((n) => n.id === id);
    if (i >= 0) app.char.situational.splice(i, 1);
  }
</script>

<!-- Column labels, with the same widths as the rows below; only where there is a column to name (a list for more than one stat). -->
{#snippet heads(cls: string, edit = false)}
  <div class={['field-label flex flex-nowrap items-center gap-1', cls]} aria-hidden="true">
    <span class="w-24 shrink-0">Applies to</span>
    <span class={['min-w-0', edit ? 'flex-[2]' : 'flex-1']}>Note</span>
    {#if edit}<span class="w-24 min-w-0 flex-1">Source</span><span class="size-6 shrink-0"></span>{/if}
  </div>
{/snippet}

{#if shown.length || fromMacros.length || section.editing}
  <Subsection plain name="situational" title={label} hint="Bonuses that only apply sometimes: shown beside their stat (†) and in its tooltip, never added to the total" class={['text-sm', { 'print:hidden': !shown.length && !fromMacros.length }]} bodyClass={[section.editing ? 'flex flex-col gap-1' : 'grid grid-cols-1 gap-x-6 gap-y-1 @2xl:grid-cols-2 @5xl:grid-cols-3 *:min-w-0']}>
    {#snippet actions()}
      {#if section.editing}
        <button type="button" class="icon-btn print:hidden" aria-label="Add situational note" onclick={() => app.char.situational.push(make.situationalNote(keys[0]))}>＋</button>
      {/if}
    {/snippet}
    {#if keys.length > 1 && (shown.length || fromMacros.length || (section.editing && rows.length))}
      {#if section.editing}
        {@render heads('print:hidden', true)}
        <!-- On paper the notes list as in read-only mode, so they get that label row. -->
        {@render heads('hidden print:flex')}
      {:else}
        {@render heads('')}
        {@render heads(shown.length + fromMacros.length > 1 ? 'hidden @2xl:flex' : 'hidden')}
        {@render heads(shown.length + fromMacros.length > 2 ? 'hidden @5xl:flex' : 'hidden')}
      {/if}
    {/if}
    {#each rows as n (n.id)}
      {#if section.editing}
        <div class="flex flex-nowrap items-center gap-1 print:hidden">
          {#if keys.length > 1}<Select class="w-24 shrink-0" bind:value={n.key} options={keyOptions} aria-label="Shown with" />{/if}
          <input class="min-w-0 flex-[2]" bind:value={n.text} {placeholder} aria-label="Situational note" />
          <input class="w-24 min-w-0 flex-1" bind:value={n.source} placeholder="Source" aria-label="Source" />
          <button type="button" class="icon-btn shrink-0 text-accent" aria-label="Remove situational note" onclick={() => remove(n.id)}>✕</button>
        </div>
      {/if}
      {#if n.text.trim()}
        <div class={['flex flex-nowrap items-baseline gap-1', { 'hidden print:flex': section.editing }]}>
          {#if keys.length > 1}<span class="w-24 shrink-0 truncate font-semibold">{keyName(n.key)}</span>{/if}
          <span class="min-w-0 flex-1">{n.text}{#if n.source}{' '}<span class="opacity-60">({n.source})</span>{/if}</span>
        </div>
      {/if}
    {/each}
    {#each fromMacros as n, i (i)}
      <div class="flex flex-nowrap items-baseline gap-1 opacity-80" title="From an active macro; switch it off in Macros">
        {#if keys.length > 1}<span class="w-24 shrink-0 truncate font-semibold">{keyName(n.key)}</span>{/if}
        <span class="min-w-0 flex-1">{n.text} <span class="opacity-60">({n.source})</span></span>
        <span class="chip shrink-0 text-[0.6rem] uppercase">macro</span>
      </div>
    {/each}
  </Subsection>
{/if}
