<script lang="ts">
  import type { Snippet } from 'svelte';
  import { uid } from '../model/id';
  import InfoPopover from './InfoPopover.svelte';

  interface Props {
    open: boolean;
    title: string;
    subtitle?: string;
    width?: string;
    flyout?: boolean;
    children: Snippet;
    footer?: Snippet;
    info?: Snippet;
    infoTitle?: string;
  }
  let { open = $bindable(), title, subtitle, width = 'max-w-2xl', flyout = false, children, footer, info, infoTitle }: Props = $props();

  let dialog: HTMLDialogElement;
  const titleId = `modal-${uid()}`;

  $effect(() => {
    if (open && !dialog.open) flyout ? dialog.show() : dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  });
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<dialog
  bind:this={dialog}
  class={[
    'w-full flex-col bg-paper p-0 text-ink shadow-xl open:flex print:hidden',
    flyout
      ? 'fixed inset-y-0 right-0 left-auto z-45 m-0 h-dvh max-h-none border-l border-ink/30'
      : 'm-auto max-h-[90vh] rounded-sm backdrop:bg-scrim',
    width,
  ]}
  aria-labelledby={titleId}
  onclose={() => (open = false)}
  onclick={(e) => e.target === dialog && dialog.close()}
  onkeydown={(e) => flyout && e.key === 'Escape' && dialog.close()}
>
  {#if open}
    <header class="flex items-start justify-between gap-2 border-b border-ink/20 px-4 py-3">
      <div>
        <h2 id={titleId} class="font-display text-lg font-bold">{title}</h2>
        {#if subtitle}<p class="text-sm opacity-70">{subtitle}</p>{/if}
      </div>
      <div class="flex items-center gap-1">
        {#if info}<InfoPopover title={infoTitle ?? title}>{@render info()}</InfoPopover>{/if}
        <button type="button" class="icon-btn" aria-label="Close" onclick={() => dialog.close()}>✕</button>
      </div>
    </header>
    <div class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 py-3">
      {@render children()}
    </div>
    {#if footer}
      <footer class="border-t border-ink/20 px-4 py-2">{@render footer()}</footer>
    {/if}
  {/if}
</dialog>
