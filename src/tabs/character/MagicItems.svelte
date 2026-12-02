<script lang="ts">
  import Subsection from '../../lib/ui/Subsection.svelte';
  import type { Item, MagicSlot } from '../../lib/model/types';
  import { app } from '../../lib/state.svelte';
  import Section from '../../lib/ui/Section.svelte';
  import InfoTips from '../../lib/ui/InfoTips.svelte';
  import { effectLabel } from '../../lib/rules/itemEffects';
  import { auraStrength, auraText, aurasBySchool } from '../../lib/rules/items';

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
  /** Every magic item on you, by school: what detect magic picks up. */
  const auras = $derived(aurasBySchool(app.char.items));
  const extra = (it: Item) => [...it.effects.map(effectLabel), auraText(it.aura)].filter(Boolean).join(' · ');

  const TIPS = [
    ['Effect values in brackets', 'After an item\'s name: the bonuses it gives while equipped and on you, then its aura (school and strength). Set them in Equipment\'s edit mode.'],
  ] as const;
</script>

{#snippet details(it: Item)}{#if extra(it)}<span class="ml-1 text-xs opacity-70">({extra(it)})</span>{/if}{/snippet}

<Section id="magicItems">
  {#snippet info()}
    <p>Magic items come from your gear. In Equipment's edit mode, mark an item Magic, give it a slot and mark it equipped to list it here.</p>
    <p>Auras come with picked items (or set School and CL in Equipment's edit mode); strength follows the caster level: faint up to 5th, moderate to 11th, strong to 20th, overwhelming beyond. The Auras list groups every magic item on you, worn or not, by school, as detect magic reveals them.</p>
    <p>Items can carry effects (+ Effect in Equipment's edit mode) that apply while equipped and on you, such as a belt's enhancement bonus to Strength. Picking a stat belt or headband, cloak of resistance, ring of protection, amulet of natural armor or bracers of armor fills its effect in. Same-typed bonuses don't stack, so a belt and Bull's Strength give the higher of the two.</p>
    <InfoTips tips={TIPS} />
  {/snippet}
  <table class="w-full text-sm">
    <tbody>
      {#each SLOTS as s (s.slot + s.index)}
        {@const items = bySlot.get(s.slot) ?? []}
        {@const shown = s.slot === 'ring' ? items.slice(s.index, s.index + 1) : s.index === 0 ? items : []}
        <tr class="border-b border-ink/10 last:border-b-0">
          <th class="w-20 py-1 text-right align-middle">{s.slot}</th>
          <td class="py-1 pl-2 align-middle">
            {#each shown as it, i (it.id)}{i ? ', ' : ''}{it.name}{@render details(it)}{/each}
          </td>
        </tr>
      {/each}
    </tbody>
  </table>
  <Subsection name="slotless" title="Slotless" class="mt-1">
  <ul class="text-sm">
    {#each slotless as it (it.id)}<li class="border-b border-ink/10 last:border-b-0 py-1">{it.name}{@render details(it)}</li>{/each}
    <li class="hidden h-6 border-b border-ink/20 print:block"></li>
  </ul>
  </Subsection>
  {#if auras.length}
    <Subsection name="auras" title="Auras" class="mt-1">
    <dl class="text-sm" aria-label="Auras by school">
      {#each auras as g (g.school)}
        <div class="flex gap-2 border-b border-ink/10 last:border-b-0 py-1">
          <dt class="w-28 shrink-0 font-semibold capitalize">{g.school || 'Unknown'}</dt>
          <dd class="min-w-0 flex-1">
            {#each g.items as it, i (it.id)}{i ? ', ' : ''}{it.name}{#if auraStrength(it.aura.cl)}{' '}<span class="text-xs opacity-70">({auraStrength(it.aura.cl)})</span>{/if}{/each}
          </dd>
        </div>
      {/each}
    </dl>
    </Subsection>
  {/if}
</Section>
