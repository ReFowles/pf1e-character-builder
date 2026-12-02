<script lang="ts">
  import Subsection from '../../lib/ui/Subsection.svelte';
  import type { Item, MagicSlot } from '../../lib/model/types';
  import { app } from '../../lib/state.svelte';
  import Section from '../../lib/ui/Section.svelte';
  import { auraStrength, aurasBySchool } from '../../lib/rules/items';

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
  /** Every magic item on you, worn or not, by school: what detect magic picks up. */
  const auras = $derived(aurasBySchool(app.char.items));
</script>

<Section id="magicItems">
  {#snippet info()}
    <p>The magic items you are wearing, by body slot. They come from your gear: in Equipment, open an item's settings (the gear button), mark it Magic and give it a slot, then tick Eqp to list it here.</p>
    <p>What an item does (its bonuses, aura and caster level) is set and shown in Equipment.</p>
    <p>The Auras list groups every magic item on you, worn or not, by the school of its aura, with each aura's strength as detect magic reads it: faint up to caster level 5, moderate to 11, strong to 20, overwhelming beyond. Set an item's school and caster level in its settings in Equipment.</p>
  {/snippet}
  <table class="w-full text-sm">
    <tbody>
      {#each SLOTS as s (s.slot + s.index)}
        {@const items = bySlot.get(s.slot) ?? []}
        {@const shown = s.slot === 'ring' ? items.slice(s.index, s.index + 1) : s.index === 0 ? items : []}
        <tr class="border-b border-ink/10 last:border-b-0">
          <th class="w-20 py-1 text-right align-middle">{s.slot}</th>
          <td class="py-1 pl-2 align-middle">
            {#each shown as it, i (it.id)}{i ? ', ' : ''}{it.name}{/each}
          </td>
        </tr>
      {/each}
    </tbody>
  </table>
  <Subsection name="slotless" title="Slotless" class="mt-1">
  <ul class="text-sm">
    {#each slotless as it (it.id)}<li class="border-b border-ink/10 last:border-b-0 py-1">{it.name}</li>{/each}
    <li class="hidden h-6 border-b border-ink/20 print:block"></li>
  </ul>
  </Subsection>
  {#if auras.length}
    <Subsection name="auras" title="Auras" class="mt-1">
      <dl class="text-sm" aria-label="Auras by school">
        {#each auras as g (g.school)}
          <div class="flex gap-2 border-b border-ink/10 py-1 last:border-b-0">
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
