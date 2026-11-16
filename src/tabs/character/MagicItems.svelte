<script lang="ts">
  import type { Item, MagicSlot } from '../../lib/model/types';
  import { app } from '../../lib/state.svelte';
  import Section from '../../lib/ui/Section.svelte';
  import { effectLabel } from '../../lib/rules/itemEffects';

  // Body slots in sheet order; two ring slots.
  const SLOTS: { slot: MagicSlot; index: number }[] = (
    ['head', 'headband', 'eyes', 'shoulders', 'neck', 'chest', 'body', 'belt', 'wrist', 'hands', 'ring', 'ring', 'feet'] as MagicSlot[]
  ).map((slot, i, all) => ({ slot, index: all.slice(0, i).filter((s) => s === slot).length }));

  /** Equipped gear, grouped by slot. */
  const bySlot = $derived.by(() => {
    const out = new Map<string, Item[]>();
    for (const it of app.char.items) {
      if (!it.equipped || !it.magic || !it.slot) continue;
      out.set(it.slot, [...(out.get(it.slot) ?? []), it]);
    }
    return out;
  });
  const slotless = $derived(bySlot.get('slotless') ?? []);
</script>

<Section id="magicItems">
  {#snippet info()}
    <p>Magic items come from your gear. In Equipment's edit mode, mark an item Magic, give it a slot and mark it equipped to list it here.</p>
    <p>Items can carry effects (+ Effect in Equipment's edit mode) that apply while equipped and on you, such as a belt's enhancement bonus to Strength. Picking a stat belt or headband, cloak of resistance, ring of protection, amulet of natural armor or bracers of armor fills its effect in. Same-typed bonuses don't stack, so a belt and Bull's Strength give the higher of the two.</p>
  {/snippet}
  <table class="w-full text-sm">
    <tbody>
      {#each SLOTS as s (s.slot + s.index)}
        {@const items = bySlot.get(s.slot) ?? []}
        {@const shown = s.slot === 'ring' ? items.slice(s.index, s.index + 1) : s.index === 0 ? items : []}
        <tr class="border-b border-ink/10">
          <th class="w-20 py-1 text-right align-middle">{s.slot}</th>
          <td class="py-1 pl-2 align-middle">
            {#each shown as it, i (it.id)}{i ? ', ' : ''}{it.name}{#if it.effects.length}<span class="ml-1 text-xs opacity-70">({it.effects.map(effectLabel).join(', ')})</span>{/if}{/each}
          </td>
        </tr>
      {/each}
    </tbody>
  </table>
  <div class="subhead mt-1">Slotless</div>
  <ul class="text-sm">
    {#each slotless as it (it.id)}<li class="border-b border-ink/10 py-1">{it.name}{#if it.effects.length}<span class="ml-1 text-xs opacity-70">({it.effects.map(effectLabel).join(', ')})</span>{/if}</li>{/each}
    <li class="hidden h-6 border-b border-ink/20 print:block"></li>
  </ul>
</Section>
