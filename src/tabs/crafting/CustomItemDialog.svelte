<script lang="ts">
  import { make } from '../../lib/model/defaults';
  import type { CraftComponent, CraftProject } from '../../lib/model/types';
  import { CRAFT_EFFECT_DEFS, DURATION_LABEL, buildPrice, craftEffectDef } from '../../lib/rules/customItem';
  import { app } from '../../lib/state.svelte';
  import InfoTips from '../../lib/ui/InfoTips.svelte';
  import Modal from '../../lib/ui/Modal.svelte';
  import NumInput from '../../lib/ui/NumInput.svelte';
  import Select from '../../lib/ui/Select.svelte';
  import { gp } from '../../lib/ui/format';

  // Builds a custom magic item's price from what it does, using the Core Rulebook's table
  // for estimating magic item values. The project's price follows the total as it changes.
  interface Props {
    project: CraftProject | null;
  }
  let { project = $bindable() }: Props = $props();

  let open = $state(false);
  $effect(() => {
    if (project) open = true;
  });
  $effect(() => {
    if (!open) project = null;
  });
  const p = $derived(project && app.char.crafting.projects.includes(project) ? project : null);
  const price = $derived(p?.build ? buildPrice(p.build) : null);
  // The project's price (and a caster level, when spell effects suggest one) follow the build.
  $effect(() => {
    if (!p || !price) return;
    if (p.price !== price.total) p.price = price.total;
    if (price.casterLevel && p.cl < price.casterLevel) p.cl = price.casterLevel;
  });

  const KIND_OPTIONS = CRAFT_EFFECT_DEFS.map((d) => ({ value: d.kind, label: d.label, group: d.group, title: d.formula }));
  const DURATION_OPTIONS = (Object.keys(DURATION_LABEL) as CraftComponent['duration'][]).map((k) => ({ value: k, label: DURATION_LABEL[k] }));
  const counted = (id: string) => price?.parts.find((x) => x.id === id);
</script>

<Modal bind:open title={p?.name || 'Custom magic item'} subtitle="Price builder" width="max-w-2xl max-sm:h-dvh max-sm:max-h-none">
  {#snippet info()}
    <p>Estimates a custom magic item's market price from what it does, using the Core Rulebook's table for estimating magic item values. It is a starting point: compare the result with similar published items, and your GM decides.</p>
    <InfoTips
      tips={[
        ['Effect', 'What the item does. Bonuses are priced by the square of the bonus; spell effects by spell level × caster level.'],
        ['Bonus / SR / gp', 'The size of the bonus, the spell resistance granted (only points over 12 cost anything), or a set amount in gp.'],
        ['Spell lvl / CL', 'The spell\'s level (0 counts as ½) and the caster level it is made at.'],
        ['Duration', 'For a continuous effect, the duration of the spell it copies: shorter spells cost more as a constant effect.'],
        ['Per day', 'Uses per day for command-word and use-activated effects. Fewer than five lowers the price; 0 means unlimited.'],
        ['Counts as', 'On an item that takes a body slot, the dearest effect counts in full and each other one at 1½ times.'],
        ['No body slot', 'A slotless item costs twice as much.'],
        ['Adjust %', 'Other changes from the table: −10 if it needs a skill to use, −30 if it needs a class or alignment.'],
      ]}
    />
  {/snippet}
  {#if p?.build}
    {@const build = p.build}
    <label class="field">
      <input class="font-semibold" bind:value={p.name} placeholder="Name the item" aria-label="Item name" />
      <span class="field-label">Item</span>
    </label>
    <div class="flex flex-col gap-2">
      {#each build.components as x, i (x.id)}
        {@const def = craftEffectDef(x.kind)}
        {@const c = counted(x.id)}
        <div class="flex flex-col gap-1.5 rounded-sm border border-ink/20 p-2" role="group" aria-label="Effect {i + 1}">
          <div class="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
            <label class="field">
              <Select bind:value={x.kind} options={KIND_OPTIONS} aria-label="Kind of effect" />
              <span class="field-label">Effect · {def.formula}</span>
            </label>
            <button type="button" class="icon-btn text-accent" aria-label="Remove effect {i + 1}" onclick={() => build.components.splice(i, 1)}>✕</button>
          </div>
          <div class="flex flex-wrap items-start gap-2">
            {#if def.needs === 'bonus' || def.needs === 'sr' || def.needs === 'gp'}
              <label class="field w-20">
                <NumInput bind:value={x.bonus} aria-label={def.needs === 'sr' ? 'Spell resistance' : def.needs === 'gp' ? 'Amount in gp' : x.kind === 'bonusSpell' ? 'Spell level' : 'Bonus'} />
                <span class="field-label">{def.needs === 'sr' ? 'SR' : def.needs === 'gp' ? 'gp' : x.kind === 'bonusSpell' ? 'Spell lvl' : 'Bonus'}</span>
              </label>
            {:else}
              <label class="field w-16"><NumInput bind:value={x.spellLevel} aria-label="Spell level" /><span class="field-label">Spell lvl</span></label>
              <label class="field w-16"><NumInput bind:value={x.casterLevel} aria-label="Caster level" /><span class="field-label">CL</span></label>
              {#if def.needs === 'spellContinuous'}
                <label class="field w-48"><Select bind:value={x.duration} options={DURATION_OPTIONS} aria-label="Duration of the spell" /><span class="field-label">Duration</span></label>
              {/if}
              {#if def.needs === 'spellUses' || def.needs === 'spellContinuous'}
                <label class="field w-16" title="Uses per day; 0 for unlimited"><NumInput bind:value={x.perDay} aria-label="Uses per day" /><span class="field-label">Per day</span></label>
              {/if}
            {/if}
            <label class="field min-w-32 flex-1">
              <input bind:value={x.label} placeholder={def.needs === 'bonus' ? '+2 Dexterity' : 'What it is'} aria-label="What it is" />
              <span class="field-label">Note</span>
            </label>
            <div class="field w-28 text-right">
              <span class="h-7 leading-7 font-semibold tabular-nums">{gp(c?.counted ?? 0)}</span>
              <span class="field-label">{c && c.counted !== c.base ? `Counts as · ${gp(c.base)} × 1½` : 'Counts as'}</span>
            </div>
          </div>
        </div>
      {:else}
        <p class="text-sm italic opacity-60">Add what the item does.</p>
      {/each}
      <button type="button" class="add-btn self-start" onclick={() => build.components.push(make.craftComponent())}>+ Effect</button>
    </div>
    <div class="flex flex-wrap items-end gap-x-4 gap-y-2">
      <label class="inline-flex items-center gap-1.5 text-sm" title="Takes no body slot: twice the price"><input type="checkbox" bind:checked={build.slotless} />No body slot (×2)</label>
      <label class="field w-20" title="−10 if it needs a skill to use, −30 if it needs a class or alignment"><NumInput bind:value={build.adjust} signed aria-label="Other adjustment in percent" /><span class="field-label">Adjust %</span></label>
      <label class="field w-16" title="The item's caster level: its DC is 5 + this"><NumInput bind:value={p.cl} aria-label="Item caster level" /><span class="field-label">Item CL</span></label>
    </div>
  {/if}
  {#snippet footer()}
    <div class="flex flex-wrap items-center justify-between gap-2">
      <span class="text-sm">Market price <strong class="tabular-nums">{gp(price?.total ?? 0)}</strong> · materials <strong class="tabular-nums">{gp((price?.total ?? 0) / 2)}</strong></span>
      <button type="button" class="btn-primary" onclick={() => (open = false)}>Done</button>
    </div>
  {/snippet}
</Modal>
