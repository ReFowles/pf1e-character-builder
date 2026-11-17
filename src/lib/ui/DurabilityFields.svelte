<script lang="ts">
  import type { Durability } from '../rules/durability';
  import NumInput from './NumInput.svelte';

  // Hardness and hit points of a weapon, armor piece or shield. In edit mode: the
  // overrides (blank = the default for its type and material) and damage taken.
  // Otherwise a chip once it's damaged, marked when broken.
  interface Props {
    item: { hardness: number | null; hp: number | null; hpDamage: number };
    d: Durability;
    name: string;
    editing: boolean;
  }
  let { item, d, name, editing }: Props = $props();

  const parse = (v: string) => (v.trim() === '' || !Number.isFinite(Number(v)) ? null : Math.max(0, Math.round(Number(v))));
  const tip = $derived(
    d.broken
      ? `Broken: weapons take −2 on attack and damage and only threaten on a 20 (×2); armor and shields give half their AC bonus and double their check penalty.${d.destroyed ? ' Destroyed at 0 hp.' : ''}`
      : 'Broken at half its hit points',
  );
</script>

{#if editing}
  <span class="inline-flex flex-wrap items-center gap-1 text-xs" title="Hardness and hit points (blank uses the default for its type, material and enhancement)">
    <span class="field-label">Hardness</span>
    <input class="num h-6 w-10" value={item.hardness ?? ''} placeholder={String(d.hardness)} onchange={(e) => (item.hardness = parse(e.currentTarget.value))} aria-label="{name} hardness" />
    <span class="field-label">HP</span>
    <NumInput class="h-6 w-10" bind:value={() => Math.max(0, d.hp - item.hpDamage), (v) => (item.hpDamage = Math.max(0, d.hp - v))} aria-label="{name} hit points left" title="Hit points left" />
    <span>/</span>
    <input class="num h-6 w-10" value={item.hp ?? ''} placeholder={String(d.hp)} onchange={(e) => (item.hp = parse(e.currentTarget.value))} aria-label="{name} maximum hit points" />
    {#if d.broken}<span class="font-semibold text-accent" title={tip}>{d.destroyed ? 'destroyed' : 'broken'}</span>{/if}
  </span>
{:else if d.damage > 0}
  <span class={['chip shrink-0 py-0 text-[0.65rem] tabular-nums', { 'border-accent text-accent': d.broken }]} title="Hardness {d.hardness}. {tip}">
    {d.broken ? (d.destroyed ? 'destroyed' : 'broken') : 'hp'} {Math.max(0, d.hp - d.damage)}/{d.hp}
  </span>
{/if}
