<script lang="ts">
  import { rollable } from '../dice/rollable';
  import type { RollPart } from '../dice/roll';

  interface Props {
    text: string;
    onroll?: { title: string; subtitle?: string; bonus: number; parts: RollPart[]; extras?: { label: string; notation: string }[]; tip?: string; bonuses?: number[] };
  }
  let { text, onroll }: Props = $props();
  const pieces = $derived(text.split('/').map((p, i) => (i ? `/${p}` : p)));
  const step = (i: number) => (onroll?.bonuses ? (onroll.bonuses[i] ?? onroll.bonus) - onroll.bonus : -5 * i);
  const opts = (i: number) =>
    onroll
      ? {
          title: pieces.length > 1 ? `${onroll.title} ${i + 1}` : onroll.title,
          subtitle: onroll.subtitle,
          bonus: onroll.bonus + step(i),
          parts: step(i) ? [...onroll.parts, { source: `${onroll.bonuses ? 'Attack' : 'Iterative attack'} ${i + 1}`, value: step(i) }] : onroll.parts,
          extras: onroll.extras,
          tip: onroll.tip,
        }
      : { title: '', bonus: 0, disabled: true };
</script>

{#each pieces as p, i (i)}<span class="inline-block whitespace-nowrap">{#if i}/{/if}<span use:rollable={opts(i)}>{i ? p.slice(1) : p}</span></span>{/each}
