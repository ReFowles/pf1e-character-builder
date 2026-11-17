<script lang="ts">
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
  import type { PoolCost, SpecialAbility } from '../../lib/model/types';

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
    <p>Maximums can be formulas, e.g. <code>3 + @cha.mod</code>. "Reset rounds" and "New day" clear per-round and per-day counters; "New day" also refills Resources.</p>
    <p><strong>Pool costs</strong>: an ability that spends from a shared pool (abundant step: 2 ki, a deed: 1 grit) gets a cost instead of its own counter. Pools are Resources under Readiness; "Use" spends from the pool, so every ability that draws on it shares one count.</p>
  {/snippet}
  {#snippet actions()}
    <button type="button" class="head-btn" onclick={() => reset('round')}>Reset rounds</button>
    <button type="button" class="head-btn" onclick={() => reset('day')}>New day</button>
  {/snippet}
  <EditMode>{#snippet children(editing)}
  <DynamicList
    bind:items={c.specialAbilities}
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
</Section>
