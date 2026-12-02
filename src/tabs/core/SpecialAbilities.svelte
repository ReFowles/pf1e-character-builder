<script lang="ts">
  import Subsection from '../../lib/ui/Subsection.svelte';
  import { keepSize } from '../../lib/ui/keepSize.svelte';
  import { make } from '../../lib/model/defaults';
  import type { UsePeriod } from '../../lib/model/types';
  import { app } from '../../lib/state.svelte';
  import Section from '../../lib/ui/Section.svelte';
  import Field from '../../lib/ui/Field.svelte';
  import FormulaInput from '../../lib/ui/FormulaInput.svelte';
  import UsesTracker from '../../lib/ui/UsesTracker.svelte';
  import DynamicList from '../../lib/ui/DynamicList.svelte';
  import EditMode from '../../lib/ui/EditMode.svelte';
  import Select, { opts } from '../../lib/ui/Select.svelte';
  import NumInput from '../../lib/ui/NumInput.svelte';
  import { payCost, poolState, refillPools } from '../../lib/rules/pools';
  import { consumableRows, useConsumable } from '../../lib/rules/consumables';
  import { loadDb } from '../../lib/db';
  import type { DbBuff } from '../../lib/db/types';
  import { findBuff, switchOnBuff } from '../../lib/rules/buffMacros';
  import { abilityAvailable, discardItem } from '../../lib/rules/itemMacros';
  import type { Item } from '../../lib/model/types';
  import type { PoolCost, SpecialAbility } from '../../lib/model/types';
  import InfoTips from '../../lib/ui/InfoTips.svelte';

  const c = $derived(app.char);
  const PERIODS: UsePeriod[] = ['round', 'minute', 'hour', 'day', 'week', 'month', 'year', 'other'];

  function reset(per: UsePeriod) {
    for (const a of c.specialAbilities) for (const u of a.uses) if (u.per === per) u.used = 0;
    // Pools (ki, grit…) refill with rest, so a new day refills them too.
    if (per === 'day') refillPools(c);
    app.notify(per === 'day' ? 'New day: per-day uses reset and pools refilled.' : `Reset all per-${per} uses.`);
  }

  const poolOptions = $derived(c.resources.map((r) => ({ value: r.id, label: r.name.trim() || 'Unnamed pool' })));
  const pool = (k: PoolCost) => poolState(c, app.d.resources, k.resourceId);

  const consumables = $derived(consumableRows(c.items));
  // Potions and wands of buff spells can switch their macro on as they're used.
  let buffs = $state<DbBuff[]>([]);
  $effect(() => {
    if (consumables.length && !buffs.length) loadDb('buffs').then((x) => (buffs = x)).catch(() => {});
  });
  const buffOf = (it: Item) => (/^(potion|oil|scroll|wand|elixir)\s+of\b/i.test(it.name.trim()) ? findBuff(buffs, it.name) : undefined);
  function spendAndSwitchOn(it: Item, buff: DbBuff) {
    if (!useConsumable(it)) return;
    const m = switchOnBuff(c, buff, it);
    app.notify(`Used ${it.name}: ${m.name} is on (Macros).`);
  }
  const leftText = (kind: 'charges' | 'quantity', n: number) => (kind === 'charges' ? `${n} charge${n === 1 ? '' : 's'}` : `×${n}`);
  function spend(it: Item) {
    if (!useConsumable(it)) return;
    const left = it.consumable === 'charges' ? it.charges : it.quantity;
    app.notify(`Used ${it.name || 'item'}: ${it.consumable === 'charges' ? `${left} charge${left === 1 ? '' : 's'}` : left} left.`);
  }
  function removeFromGear(it: Item) {
    discardItem(c, it);
    app.notify(`Removed ${it.name || 'the item'} from Equipment.`);
  }

  function use(a: SpecialAbility, k: PoolCost) {
    const p = pool(k);
    if (!p) return;
    if (!payCost(c, app.d.resources, k)) return app.notify(`Not enough ${p.resource.name || 'points'}: ${p.left} left.`);
    app.notify(`${a.name || 'Ability'}: spent ${k.amount} ${p.resource.name} (${p.left - k.amount} left).`);
  }
</script>

<Section id="special" editable>
  {#snippet info()}
    <p>Track limited-use abilities from classes, feats, racial traits and items. Each can have several counters (e.g. 3/day and 5 rounds).</p>
    <p>Powers from items (a bag of tricks, a metamagic rod) show only while the item is on you, and worn if it has a slot; edit mode shows them dimmed otherwise. They leave with the item.</p>
    <p><strong>Consumables</strong> are listed from Equipment: gear marked "Used up" (potions, scrolls, wands, alchemist's fire) that's on you. Use spends a charge or one from the stack in Equipment, so there's one count. An empty wand stays (it still sells); a stack used up can be removed from your gear.</p>
    <p>Maximums can be formulas, e.g. <code>3 + @cha.mod</code>. "Reset rounds" and "New day" clear per-round and per-day counters; "New day" also refills Resources.</p>
    <p><strong>Pool costs</strong>: an ability that spends from a shared pool (abundant step: 2 ki, a deed: 1 grit) gets a cost instead of its own counter. Pools are Resources under Readiness; "Use" spends from the pool, so every ability that draws on it shares one count.</p>
    <InfoTips tips={[
      ['Reset rounds', 'Resets per-round uses.'],
      ['Pool (cost)', 'Spend points from a shared pool (ki, grit, arcane pool) each use. Add a pool under Readiness → Resources first if you have none.'],
      ['"missing pool"', 'The pool is gone from Readiness → Resources; pick another in Edit mode.'],
      ['Left in the pool', 'Points left in the pool (Readiness → Resources).'],
      ['Use (pool)', 'Spends the cost from the pool. It is disabled when the pool has too little left.'],
      ['Consumable count', 'Charges left (wands, staves) or how many you have (potions, scrolls).'],
      ['Use / Use + on', 'Use spends a charge or one from the stack. Use + on also switches on the item\'s buff macro (added at the item\'s caster level if you don\'t have it).'],
      ['empty', 'An empty wand is still worth selling.'],
    ]} />
  {/snippet}
  {#snippet actions()}
    <button type="button" class="head-btn" aria-label="Reset rounds" title="Reset per-round uses" onclick={() => reset('round')}><span class="max-sm:hidden">Reset rounds</span><span class="sm:hidden">Rounds ↺</span></button>
    <button type="button" class="head-btn" onclick={() => reset('day')}>New day</button>
  {/snippet}
  <EditMode>{#snippet children(editing)}
  <DynamicList
    bind:items={c.specialAbilities}
    hidden={(a) => !abilityAvailable(c, a)}
    onadd={() => c.specialAbilities.push(make.specialAbility())}
    addLabel="Special ability"
    empty="Rage, Channel Energy, Bombs, Wild Shape…"
    class="grid grid-cols-1 gap-2 @2xl:grid-cols-2 @5xl:grid-cols-3"
  >
    {#snippet item(a)}
      <div class="grid grid-cols-[2fr_1fr] gap-2">
        <Field label="Ability"><input class="font-semibold" bind:value={a.name} /></Field>
        <Field label="Source"><input bind:value={a.source} placeholder="Class, feat, item…" /></Field>
      </div>
      <div class="mt-1 flex flex-col gap-1">
        {#each a.uses as u, i (u.id)}
          <div class="flex flex-wrap items-center gap-1 text-sm">
            {#if editing}<button type="button" class="icon-btn text-accent print:hidden" aria-label="Remove uses" onclick={() => a.uses.splice(i, 1)}>✕</button>{/if}
            <FormulaInput class="w-12" bind:value={u.max} bind:expr={u.maxExpr} result={app.d.uses[u.id] ?? u.max} label="Max uses" />
            <span>/</span>
            <Select bind:value={u.per} options={opts(PERIODS, (p) => p)} aria-label="Per" />
            <UsesTracker max={app.d.uses[u.id] ?? u.max} bind:used={u.used} label="{a.name} use" />
          </div>
        {/each}
        {#each a.costs as k, i (k.id)}
          {@const p = pool(k)}
          <div class="flex flex-wrap items-center gap-1 text-sm">
            {#if editing}
              <button type="button" class="icon-btn text-accent print:hidden" aria-label="Remove pool cost" onclick={() => a.costs.splice(i, 1)}>✕</button>
              <NumInput class="w-12" bind:value={k.amount} aria-label="Points per use" />
              <Select class="min-w-24" bind:value={k.resourceId} options={poolOptions} placeholder={p || !k.resourceId ? 'Pool…' : 'Missing pool'} aria-label="Pool" />
            {:else}
              <span class="font-semibold tabular-nums">{k.amount}</span>
              <span class={{ 'text-accent': !p }} title={p ? undefined : 'This pool is gone from Readiness → Resources; pick another in Edit mode'}>{p ? p.resource.name || 'Unnamed pool' : 'missing pool'}</span>
            {/if}
            {#if p}
              <span class="tabular-nums opacity-70" title="Left in the pool (Readiness → Resources)">· {p.left}/{p.max} left</span>
              <button type="button" class="btn py-0 text-xs disabled:opacity-40 print:hidden" disabled={p.left < k.amount} title={p.left < k.amount ? `Needs ${k.amount}, ${p.left} left` : `Spend ${k.amount} ${p.resource.name}`} onclick={() => use(a, k)}>Use</button>
            {/if}
          </div>
        {/each}
        {#if editing}
          <div class="flex gap-3 print:hidden">
            <button type="button" class="text-xs underline opacity-70" onclick={() => a.uses.push(make.useCounter())}>+ uses</button>
            <button
              type="button"
              class="text-xs underline opacity-70 disabled:opacity-30"
              disabled={!c.resources.length}
              title={c.resources.length ? 'Spend points from a shared pool (ki, grit, arcane pool) each use' : 'Add a pool under Readiness → Resources first'}
              onclick={() => a.costs.push(make.poolCost(c.resources[0]?.id ?? ''))}>+ pool cost</button
            >
          </div>
        {/if}
      </div>
      <textarea use:keepSize={`${a.id}:notes`} class="mt-1 w-full text-sm" rows="1" bind:value={a.notes} placeholder="Notes" aria-label="Notes"></textarea>
    {/snippet}
    {#snippet blank()}<div class="h-14"></div>{/snippet}
  </DynamicList>
  {/snippet}</EditMode>

  {#if consumables.length}
    <Subsection name="consumables" title="Consumables" class="mt-1">
    <ul class="grid grid-cols-1 gap-x-4 text-sm @2xl:grid-cols-2 @5xl:grid-cols-3" aria-label="Consumables">
      {#each consumables as { item: it, kind, left } (it.id)}
        <li class={['flex items-center gap-2 border-b border-ink/10 last:border-b-0 py-0.5', { 'opacity-50': kind === 'charges' && left === 0 }]}>
          <div class="min-w-0 flex-1">
            <div class="truncate font-semibold" title={it.name}>{it.name || 'Unnamed item'}</div>
            {#if it.notes.trim()}<div class="truncate text-xs opacity-70" title={it.notes}>{it.notes}</div>{/if}
          </div>
          <span class="shrink-0 tabular-nums" title={kind === 'charges' ? 'Charges left' : 'How many you have'}>{leftText(kind, left)}</span>
          {#if left > 0}
            {@const buff = buffOf(it)}
            {#if buff}
              <button type="button" class="btn shrink-0 py-0 text-xs print:hidden" aria-label="Use {it.name} and switch on {buff.name}" title="Use one and switch on its {buff.name} macro (added at the item's caster level if you don't have it)" onclick={() => spendAndSwitchOn(it, buff)}>Use + on</button>
            {/if}
            <button type="button" class="btn shrink-0 py-0 text-xs print:hidden" aria-label="Use {it.name}" title={kind === 'charges' ? 'Spend a charge' : 'Use one'} onclick={() => spend(it)}>Use</button>
          {:else if kind === 'quantity'}
            <button type="button" class="shrink-0 text-xs underline opacity-70 print:hidden" onclick={() => removeFromGear(it)}>Remove from gear</button>
          {:else}
            <span class="shrink-0 text-xs opacity-70" title="An empty wand is still worth selling">empty</span>
          {/if}
        </li>
      {/each}
    </ul>
    </Subsection>
  {/if}
</Section>
