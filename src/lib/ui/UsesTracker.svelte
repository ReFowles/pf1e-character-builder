<script lang="ts">
  interface Props {
    max: number;
    used: number;
    label?: string;
    perRow?: number;
  }
  let { max, used = $bindable(), label = 'use', perRow }: Props = $props();
  const MAX_BOXES = 10;
  const boxes = $derived(max > 0 && max <= MAX_BOXES);
  const groups = $derived(Array.from({ length: Math.ceil(max / 5) }, (_, g) => Array.from({ length: Math.min(5, max - g * 5) }, (_, i) => g * 5 + i)));
</script>

{#if boxes}
  <div
    class="flex flex-wrap items-center gap-x-2 gap-y-0.5 self-center"
    style:width={perRow ? `calc(${Math.min(max, perRow)} * 1rem + ${Math.min(max, perRow) - 1} * 0.125rem)` : undefined}
    role="group"
    aria-label="{label} tracker"
  >
    {#each groups as group, g (g)}
      <div class="flex items-center gap-0.5">
        {#each group as i (i)}
          <input type="checkbox" aria-label="{label} {i + 1}" checked={i < used} onchange={() => (used = i < used ? i : i + 1)} />
        {/each}
      </div>
    {/each}
  </div>
{:else}
  <div class="flex items-center gap-1 text-sm">
    <button type="button" class="icon-btn print:hidden" aria-label="Use one" onclick={() => (used = Math.min(max, used + 1))}>−</button>
    <span class="tabular-nums">{Math.max(0, max - used)} / {max} left</span>
    <button type="button" class="icon-btn print:hidden" aria-label="Restore one" onclick={() => (used = Math.max(0, used - 1))}>+</button>
  </div>
{/if}
