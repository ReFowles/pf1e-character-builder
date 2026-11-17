<script lang="ts" module>
  export interface RowMenuItem {
    label: string;
    title?: string;
    disabled?: boolean;
    run: () => void;
  }
</script>

<script lang="ts">
  import { uid } from '../model/id';
  import { placeList } from './popoverList';

  // A ⋯ button opening a small menu of row actions (Sell…, Away) outside edit mode.
  interface Props {
    items: RowMenuItem[];
    /** Names the row for screen readers: "Actions for <label>". */
    label: string;
  }
  let { items, label }: Props = $props();
  const id = `row-menu-${uid()}`;
  let button: HTMLButtonElement;
  let menu: HTMLDivElement;

  function choose(it: RowMenuItem) {
    menu.hidePopover();
    it.run();
  }
</script>

<button bind:this={button} type="button" class="icon-btn opacity-60 hover:opacity-100 print:hidden" popovertarget={id} aria-label="Actions for {label}" title="More actions">⋯</button>
<div
  bind:this={menu}
  {id}
  popover="auto"
  role="menu"
  class="select-list"
  ontoggle={(e) => {
    if (e.newState === 'open') placeList(button, menu);
  }}
>
  {#each items as it (it.label)}
    <button type="button" role="menuitem" class="select-option block w-full text-left hover:bg-ink/10 disabled:opacity-40" title={it.title} disabled={it.disabled} onclick={() => choose(it)}>{it.label}</button>
  {/each}
</div>
