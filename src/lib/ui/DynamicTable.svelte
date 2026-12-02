<script lang="ts" generics="T extends { id: string }">
  import type { Snippet } from 'svelte';
  import { moveItem } from '../arrays';
  import { sortable } from './sortable';
  import EditHint from './EditHint.svelte';
  import EyeIcon from './EyeIcon.svelte';
  import { useSection } from './sectionContext';

  interface Props {
    items: T[];
    /** Number of data columns rendered by `row` (for the blank print row). */
    cols: number;
    head: Snippet;
    row: Snippet<[T, number]>;
    /** Full-width line under each row (notes, descriptions). */
    detail?: Snippet<[T, number]>;
    /** Whether an item's detail line prints (e.g. only when it has text). Defaults to always. */
    detailPrints?: (item: T) => boolean;
    /** Whether an item's detail line shows at all (e.g. only in edit mode or once it has text). Defaults to always. */
    detailShows?: (item: T) => boolean;
    /** Box each item (row plus detail line) like a card. Needs `detail`. */
    cards?: boolean;
    /** Captions for the blank print row's cells, in column order (card tables, which have no header row). */
    printLabels?: string[];
    /** Adds a gear button to each row's edit-mode actions, for settings that don't fit on the row. */
    onsettings?: (item: T) => void;
    onadd?: () => void;
    /** Extra controls beside the add button (e.g. a database search). */
    tools?: Snippet;
    /** Needed when `items` is a filtered view rather than the source array. */
    onremove?: (item: T) => void;
    reorder?: boolean;
    addLabel?: string;
    empty?: string;
    class?: string;
    /** Items left out outside edit mode (and so off the printed sheet); dimmed in edit mode. */
    hidden?: (item: T) => boolean;
    /** Items shown dimmed (stashed away). */
    dimmed?: (item: T) => boolean;
    /** Adds an eye button to each row's edit-mode actions. */
    toggleHidden?: (item: T) => void;
  }
  let {
    items = $bindable(),
    cols,
    head,
    row,
    detail,
    detailPrints,
    detailShows,
    cards = false,
    printLabels,
    onsettings,
    onadd,
    tools,
    onremove,
    reorder = true,
    addLabel = 'Add',
    empty = 'Nothing yet.',
    class: cls = '',
    hidden,
    dimmed,
    toggleHidden,
  }: Props = $props();
  const off = (item: T) => hidden?.(item) ?? false;
  /** Dimmed like a hidden row: hidden in edit mode, or stashed. */
  const dim = (item: T) => off(item) || (dimmed?.(item) ?? false);

  const section = useSection();
</script>

<div>
  <!-- Rows drag by their ⠿ handle (pointer events, so touch works too). -->
  <table class={['dyn-table', cls, { cards, 'dyn-lines': !cards }]} use:sortable={{ onmove: (from, to) => moveItem(items, from, to) }}>
    <thead>
      <tr>
        {@render head()}
        {#if section.editing}<th class="w-0 print:hidden"><span class="sr-only">Actions</span></th>{/if}
      </tr>
    </thead>
    {#snippet actions(item: T, i: number)}
      {#if section.editing}
        <td class="row-actions w-px print:hidden">
          <!-- Handle, up, down, eye, remove; card tables stack them in two lines of three to save column width. -->
          <div class={cards ? 'grid grid-cols-[repeat(3,auto)]' : 'flex'}>
            {#if reorder}
              <span class="icon-btn cursor-grab touch-none select-none" data-sort-handle title="Drag to reorder" aria-hidden="true">⠿</span>
              <button type="button" class="icon-btn" aria-label="Move up" disabled={i === 0} onclick={() => moveItem(items, i, i - 1)}>↑</button>
              <button type="button" class="icon-btn" aria-label="Move down" disabled={i === items.length - 1} onclick={() => moveItem(items, i, i + 1)}>↓</button>
            {/if}
            {#if toggleHidden}
              <button type="button" class="icon-btn" aria-pressed={off(item)} aria-label={off(item) ? 'Show outside edit mode' : 'Hide outside edit mode'} title={off(item) ? 'Hidden outside edit mode and in print; click to show' : 'Hide outside edit mode and in print'} onclick={() => toggleHidden(item)}><EyeIcon off={off(item)} /></button>
            {/if}
            {#if onsettings}
              <button type="button" class="icon-btn" aria-label="Settings" title="More settings" onclick={() => onsettings(item)}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-3.5" aria-hidden="true"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" /><circle cx="12" cy="12" r="3" /></svg></button>
            {/if}
            <button type="button" class="icon-btn text-accent" aria-label="Remove row" onclick={() => (onremove ? onremove(item) : items.splice(i, 1))}>✕</button>
          </div>
        </td>
      {/if}
    {/snippet}
    {#if detail}
      <!-- One tbody per item keeps a row and its detail line together across page breaks. -->
      {#each items as item, i (item.id)}
        {#if cards && (section.editing || !off(item)) && items.slice(0, i).some((x) => section.editing || !off(x))}<tbody aria-hidden="true"><tr class="card-gap"><td colspan={cols + (section.editing ? 1 : 0)}></td></tr></tbody>{/if}
        {@const shows = !detailShows || detailShows(item)}
        {#if section.editing || !off(item)}
        <tbody class={['dyn-item', { 'item-hidden': dim(item) }]} data-sort-index={reorder ? i : undefined}>
          <tr class={{ 'has-detail': shows }}>
            {@render row(item, i)}
            {@render actions(item, i)}
          </tr>
          {#if shows}
            <tr class={['detail-row', { 'print:hidden': detailPrints && !detailPrints(item) }]}>
              <td colspan={cols}>{@render detail(item, i)}</td>
              {#if section.editing}<td class="row-actions w-px print:hidden"></td>{/if}
            </tr>
          {/if}
        </tbody>
        {/if}
      {/each}
    {/if}
    <tbody>
      {#if !detail}
        {#each items as item, i (item.id)}
          {#if section.editing || !off(item)}
          <tr class={{ 'item-hidden': dim(item) }} data-sort-index={reorder ? i : undefined}>
            {@render row(item, i)}
            {@render actions(item, i)}
          </tr>
          {/if}
        {/each}
      {/if}
      {#if !items.length}
        <tr class="print:hidden"><td colspan={cols + 1} class="py-2 text-center text-sm italic opacity-60">{empty}{#if onadd || tools}<EditHint />{/if}</td></tr>
      {/if}
      <!-- One blank row on paper for handwritten additions. -->
      <tr class="print-row hidden print:table-row">
        {#each { length: cols }, c (c)}<td>{#if printLabels?.[c]}<span class="field-label block whitespace-nowrap">{printLabels[c]}</span>{:else}&nbsp;{/if}</td>{/each}
      </tr>
    </tbody>
  </table>
</div>
{#if section.editing && (onadd || tools)}
  <div class="flex flex-wrap items-start gap-2 print:hidden">
    {#if onadd}<button type="button" class="add-btn" onclick={onadd}>+ {addLabel}</button>{/if}
    {#if tools}{@render tools()}{/if}
  </div>
{/if}
