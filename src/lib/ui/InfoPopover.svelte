<script lang="ts">
  import type { Snippet } from 'svelte';
  import { uid } from '../model/id';

  // An ℹ button with its popover, for places that are not a Section (modal headers, the top bar, the roll log).
  interface Props {
    /** Heading of the popover; also names the button. */
    title: string;
    children: Snippet;
    class?: string;
  }
  let { title, children, class: cls = '' }: Props = $props();
  const id = `info-${uid()}`;
</script>

<button type="button" class={['head-btn size-6 rounded-full p-0 font-serif italic print:hidden', cls]} popovertarget={id} aria-label="About {title}" title="Details">i</button>
<div {id} popover class="info-popover print:hidden">
  <div class="mb-2 flex items-center justify-between gap-4">
    <h3 class="font-display text-sm font-bold tracking-widest uppercase">{title}</h3>
    <button type="button" class="icon-btn" popovertarget={id} popovertargetaction="hide" aria-label="Close">✕</button>
  </div>
  <div class="flex flex-col gap-2 text-sm">{@render children()}</div>
</div>
