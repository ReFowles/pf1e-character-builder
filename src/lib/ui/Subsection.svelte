<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { ClassValue } from 'svelte/elements';
  import { app } from '../state.svelte';
  import Chevron from './Chevron.svelte';
  import { useSection } from './sectionContext';

  interface Props {
    title: string;
    count?: string | number;
    hint?: string;
    plain?: boolean;
    name?: string;
    defaultOpen?: boolean;
    aside?: Snippet;
    actions?: Snippet;
    class?: ClassValue;
    bodyClass?: ClassValue;
    children: Snippet;
  }
  let { title, count, hint, plain = false, name, defaultOpen = true, aside, actions, class: cls = '', bodyClass = '', children }: Props = $props();

  const section = useSection();
  const key = $derived(name && section.id ? `${section.id}:${name}` : null);
  let local = $state<boolean | null>(null);
  const open = $derived(key ? !(app.char.ui.sections[key]?.collapsed ?? !defaultOpen) : (local ?? defaultOpen));
  function toggle() {
    if (key) app.setSection(key, { collapsed: open });
    else local = !open;
  }
</script>

<div class={['flex flex-col gap-1', cls]}>
  <div class={['flex items-center gap-2', { 'subhead text-[0.8rem]': !plain }]}>
    <button type="button" class="flex min-w-0 flex-1 items-center gap-1 text-left [text-transform:inherit]" aria-expanded={open} title={hint} onclick={toggle}>
      {#if plain}
        <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" class={['size-2.5 shrink-0 opacity-70 transition-transform print:hidden', { 'rotate-90': open }]}><path d="M6 3.5 15 10l-9 6.5z" /></svg>
      {:else}
        <Chevron {open} class="size-4 print:hidden" />
      {/if}
      <span class={{ 'text-[0.7rem] font-bold tracking-wider uppercase opacity-80': plain }}>{title}{#if count !== undefined && count !== ''}{' '}({count}){/if}</span>
    </button>
    {#if aside}{@render aside()}{/if}
    {#if actions && open}{@render actions()}{/if}
  </div>
  <div class={[bodyClass, { 'screen-collapsed': !open }]}>
    {@render children()}
  </div>
</div>
