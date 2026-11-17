<script lang="ts">
  import { SAVES, SAVE_NAMES, type Save } from '../model/types';
  import type { Total } from '../rules/bonuses';
  import type { NoteDerived } from '../rules/derive';
  import Stat from './Stat.svelte';

  // The AC trio and the three saves, as two framed groups (character and companions).
  interface Props {
    ac: { normal: Total; touch: Total; flatFooted: Total };
    saves: Record<Save, Total>;
    /** Shown under save rolls in the log (a companion's name). */
    subtitle?: string;
    /** Macro dice rolled with each save. */
    saveDice?: Record<Save, { label: string; notation: string }[]>;
    /** Situational notes for AC and each save (the character's only). */
    notes?: { ac: NoteDerived[]; saves: Record<Save, NoteDerived[]> };
  }
  let { ac, saves, subtitle, saveDice, notes }: Props = $props();
</script>

<div class="group-box group-box-dark grid grid-cols-3 gap-1">
  <Stat label="AC" value={ac.normal} signed={false} size="md" notes={notes?.ac} />
  <Stat label="Touch" value={ac.touch} signed={false} notes={notes?.ac} />
  <Stat label="Flat-footed" value={ac.flatFooted} signed={false} notes={notes?.ac} />
</div>
<div class="group-box group-box-dark grid grid-cols-3 gap-1">
  {#each SAVES as s (s)}<Stat label={SAVE_NAMES[s]} value={saves[s]} size="md" roll={{ title: `${SAVE_NAMES[s]} save`, subtitle, extras: saveDice?.[s] }} notes={notes?.saves[s]} />{/each}
</div>
