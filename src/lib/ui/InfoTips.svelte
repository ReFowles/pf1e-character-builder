<script lang="ts">
  import Subsection from './Subsection.svelte';

  // The hover tooltips of a section, written out for the ℹ popover so phones can read them too.
  interface Props {
    /** Heading above the list. */
    title?: string;
    /** Each control or column and what it does. */
    tips: readonly (readonly [label: string, text: string])[];
  }
  let { title = 'Controls and options', tips }: Props = $props();
</script>

<Subsection plain name="tips" {title} class="mt-1">
<dl class="flex flex-col gap-1.5">
  {#each tips as [label, text] (label)}
    <div>
      <dt class="font-semibold">{label}</dt>
      <dd class="opacity-80">{text}</dd>
    </div>
  {/each}
</dl>
</Subsection>
