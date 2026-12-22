<script lang="ts">
  import Bio from './Bio.svelte';
  import Portrait from './Portrait.svelte';
  import Traits from './Traits.svelte';
  import Feats from './Feats.svelte';
  import ClassAbilities from './ClassAbilities.svelte';
  import Equipment from './Equipment.svelte';
  import MagicItems from './MagicItems.svelte';
  import { spillover } from '../../lib/ui/spillover';
</script>

<div class="core character-core" use:spillover={{ keepNarrow: 1 }}>
  <Bio />
  <Traits />
  <div class="core-row character-row-feats">
    <Feats />
    <ClassAbilities />
  </div>
  <div class="core-row character-row-equipment">
    <Equipment />
    <MagicItems />
  </div>
  <div class="core-right">
    <Portrait />
  </div>
</div>
