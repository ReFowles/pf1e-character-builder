<script lang="ts">
  import type { Snippet } from 'svelte';
  import { useSection } from './sectionContext';

  let { children }: { children: Snippet<[boolean]> } = $props();
  const section = useSection();
</script>

{@render children(section.editing)}
