<script lang="ts">
  // The hover tooltips of a section, written out for the ℹ popover so phones can read them too.
  interface Props {
    /** Heading above the list. */
    title?: string;
    /** Each control or column and what it does. */
    tips: readonly (readonly [label: string, text: string])[];
  }
  let { title = 'Controls and options', tips }: Props = $props();
</script>

<h4 class="mt-1 font-display text-xs font-bold tracking-widest uppercase opacity-70">{title}</h4>
<dl class="flex flex-col gap-1.5">
  {#each tips as [label, text] (label)}
    <div>
      <dt class="font-semibold">{label}</dt>
      <dd class="opacity-80">{text}</dd>
    </div>
  {/each}
</dl>
