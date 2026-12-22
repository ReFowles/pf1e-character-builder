<script lang="ts">
  import type { Total } from '../rules/bonuses';
  import { partsOf } from '../dice/roll';
  import { rollable } from '../dice/rollable';
  import type { NoteDerived } from '../rules/derive';
  import { breakdown, fmt, notesTip, plusNotation, tipLines } from './format';
  import Iterative from './Iterative.svelte';

  interface Props {
    label: string;
    value: number | Total;
    signed?: boolean;
    size?: 'sm' | 'md' | 'lg';
    display?: string;
    attacks?: number[];
    class?: string;
    roll?: boolean | { title?: string; subtitle?: string; extras?: { label: string; notation: string }[] };
    notes?: NoteDerived[];
  }
  let { label, value, signed = true, size = 'sm', display, attacks, class: cls = '', roll = false, notes = [] }: Props = $props();
  const SIZES = { sm: 'text-xl', md: 'text-2xl', lg: 'text-3xl' };
  const n = $derived(typeof value === 'number' ? value : value.total);
  const tip = $derived(typeof value === 'number' ? undefined : breakdown(value));
  const iterative = $derived(!!display?.includes('/'));
  const rollTitle = $derived((typeof roll === 'object' && roll.title) || label);
  const rollSubtitle = $derived(typeof roll === 'object' ? roll.subtitle : undefined);
  const extras = $derived(typeof roll === 'object' ? roll.extras : undefined);
  const tipWithDice = $derived(tipLines(tip, ...(extras ?? []).map((x) => `${plusNotation(x.notation)} ${x.label}`), notesTip(notes)));
  const parts = $derived(typeof value === 'number' ? [] : partsOf(value));
</script>

<div class="stat {cls}" title={tipWithDice}>
  <div
    class="stat-value text-center {SIZES[size]}"
    class:whitespace-nowrap={!iterative}
    use:rollable={{ title: rollTitle, subtitle: rollSubtitle, bonus: n, parts, extras, tip: tipWithDice, disabled: !roll || iterative }}
  >
    {#if iterative}
      <Iterative text={display!} onroll={roll ? { title: rollTitle, subtitle: rollSubtitle, bonus: n, parts, extras, tip: tipWithDice, bonuses: attacks } : undefined} />
    {:else}{display ?? (signed ? fmt(n) : n)}{/if}{#if notes.length}<sup class="ml-0.5 text-xs font-normal opacity-60" aria-label="has situational notes">†</sup>{/if}
  </div>
  <div class="field-label">{label}</div>
</div>
