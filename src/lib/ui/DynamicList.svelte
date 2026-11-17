<script lang="ts" generics="T extends { id: string }">
  import type { Snippet } from 'svelte';
  import { moveItem } from '../arrays';
  import { sortable } from './sortable';
  import EditHint from './EditHint.svelte';
  import EyeIcon from './EyeIcon.svelte';
  import { useSection } from './sectionContext';

  interface Props {
    items: T[];
    item: Snippet<[T, number]>;
    /** Blank card for print, giving room to write one more entry. */
    blank?: Snippet;
    onadd?: () => void;
    /** Extra controls beside the add button (e.g. a database search). */
    tools?: Snippet;
    addLabel?: string;
    empty?: string;
    class?: string;
    /** Items left out outside edit mode (and so off the printed sheet); dimmed in edit mode. */
    hidden?: (item: T) => boolean;
    /** Items shown dimmed (stashed away). */
    dimmed?: (item: T) => boolean;
    /** Adds an eye button to each item's edit-mode actions. */
    toggleHidden?: (item: T) => void;
  }
  let {
    items = $bindable(),
    item,
    blank,
    onadd,
    tools,
    addLabel = 'Add',
    empty = 'Nothing yet.',
    class: cls = 'flex flex-col gap-2',
    hidden,
    dimmed,
    toggleHidden,
  }: Props = $props();

  const section = useSection();
</script>

<!-- Cards drag by their ⠿ handle (pointer events, so touch works too). -->
<div class={cls} use:sortable={{ onmove: (from, to) => moveItem(items, from, to) }}>
  {#each items as it, i (it.id)}
    {@const off = hidden?.(it) ?? false}
    {#if section.editing || !off}
    <div role="listitem" data-sort-index={i} class={['group relative break-inside-avoid rounded-sm border border-ink/20 p-1.5', section.editing && 'min-h-[4.75rem] pr-7', off && 'border-dashed']}>
      <div class={{ 'opacity-50': off || dimmed?.(it) }}>
      {@render item(it, i)}
      </div>
      {#if section.editing}
      <div class="absolute top-0.5 right-0.5 flex flex-col items-center print:hidden">
        <span class="icon-btn cursor-grab touch-none select-none" data-sort-handle title="Drag to reorder" aria-hidden="true">⠿</span>
        <button type="button" class="icon-btn" aria-label="Move up" disabled={i === 0} onclick={() => moveItem(items, i, i - 1)}>↑</button>
        <button type="button" class="icon-btn" aria-label="Move down" disabled={i === items.length - 1} onclick={() => moveItem(items, i, i + 1)}>↓</button>
        {#if toggleHidden}
          <button type="button" class="icon-btn" aria-pressed={off} aria-label={off ? 'Show outside edit mode' : 'Hide outside edit mode'} title={off ? 'Hidden outside edit mode and in print; click to show' : 'Hide outside edit mode and in print'} onclick={() => toggleHidden(it)}><EyeIcon {off} /></button>
        {/if}
        <button type="button" class="icon-btn text-accent" aria-label="Remove" onclick={() => items.splice(i, 1)}>✕</button>
      </div>
      {/if}
    </div>
    {/if}
  {:else}
    <p class="text-sm italic opacity-60 print:hidden">{empty}{#if onadd || tools}<EditHint />{/if}</p>
  {/each}
  <div class="hidden rounded-sm border border-ink/20 p-1.5 print:block">
    {#if blank}{@render blank()}{:else}<div class="h-8"></div>{/if}
  </div>
</div>
{#if section.editing && (onadd || tools)}
  <div class="flex flex-wrap items-start gap-2 print:hidden">
    {#if onadd}<button type="button" class="add-btn" onclick={onadd}>+ {addLabel}</button>{/if}
    {#if tools}{@render tools()}{/if}
  </div>
{/if}
