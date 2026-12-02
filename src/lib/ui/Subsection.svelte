<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { ClassValue } from 'svelte/elements';
  import { app } from '../state.svelte';
  import Chevron from './Chevron.svelte';
  import { useSection } from './sectionContext';

  // A collapsible group inside a section, dialog or popover. Two looks: the underlined
  // subhead ("All skills", "Resources"), and `plain` for small captions with no rule
  // ("Situational", a group of racial traits). Collapsing hides it on screen only; print shows it.
  interface Props {
    title: string;
    /** Extra text after the title, e.g. a count. */
    count?: string | number;
    /** Tooltip on the heading. */
    hint?: string;
    /** Small caption heading with no underline. */
    plain?: boolean;
    /** Remembered per character as `<section>:<name>`; without it (or outside a section) the state lasts until the page reloads. */
    name?: string;
    /** Starts open unless told otherwise. */
    defaultOpen?: boolean;
    /** Text beside the heading that stays when collapsed (a count, a DC). */
    aside?: Snippet;
    /** Controls at the end of the heading (add, refill…); hidden while collapsed. */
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
  <div class={['flex items-center gap-2', { subhead: !plain }]}>
    <button type="button" class="flex min-w-0 flex-1 items-center gap-1 text-left [text-transform:inherit]" aria-expanded={open} title={hint} onclick={toggle}>
      <Chevron {open} class={plain ? 'size-3 opacity-60 print:hidden' : 'size-4 print:hidden'} />
      <span class={{ 'field-label': plain }}>{title}{#if count !== undefined && count !== ''}{' '}({count}){/if}</span>
    </button>
    {#if aside}{@render aside()}{/if}
    {#if actions && open}{@render actions()}{/if}
  </div>
  <div class={[bodyClass, { 'screen-collapsed': !open }]}>
    {@render children()}
  </div>
</div>
