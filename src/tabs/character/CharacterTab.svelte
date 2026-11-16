<script lang="ts">
  import Bio from './Bio.svelte';
  import Portrait from './Portrait.svelte';
  import Traits from './Traits.svelte';
  import Feats from './Feats.svelte';
  import ClassAbilities from './ClassAbilities.svelte';
  import Equipment from './Equipment.svelte';
  import MagicItems from './MagicItems.svelte';
  import { notch } from '../../lib/ui/notch';
</script>

<!-- Traits runs under the portrait once it ends (lib/ui/notch.ts). -->
<div class="sheet-grid character-grid" use:notch={{ section: 'traits', around: 'portrait' }}>
  <Bio />
  <Portrait />
  <Traits />
  <Feats />
  <ClassAbilities />
  <Equipment />
  <MagicItems />
</div>
