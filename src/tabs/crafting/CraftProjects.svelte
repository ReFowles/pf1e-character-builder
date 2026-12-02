<script lang="ts">
  import { make } from '../../lib/model/defaults';
  import type { CraftProject, Item } from '../../lib/model/types';
  import { consumablePrice, consumableSpec, type ConsumableKind } from '../../lib/rules/consumables';
  import { consumableItem, itemFromDb } from '../../lib/rules/dbItems';
  import { auraText } from '../../lib/rules/items';
  import DbPicker from '../../lib/ui/DbPicker.svelte';
  import CustomItemDialog from './CustomItemDialog.svelte';
  import { craftDc, craftedItem, isComplete, logSession, materialsCost, sessionProgress, sessionsLeft } from '../../lib/rules/crafting';
  import { addGp, payGp } from '../../lib/rules/selling';
  import { app } from '../../lib/state.svelte';
  import DynamicList from '../../lib/ui/DynamicList.svelte';
  import EditMode from '../../lib/ui/EditMode.svelte';
  import Field from '../../lib/ui/Field.svelte';
  import InfoTips from '../../lib/ui/InfoTips.svelte';
  import NumInput from '../../lib/ui/NumInput.svelte';
  import Section from '../../lib/ui/Section.svelte';
  import Select from '../../lib/ui/Select.svelte';
  import { keepSize } from '../../lib/ui/keepSize.svelte';
  import { fmt, gp } from '../../lib/ui/format';
  import { checkFor, craftSkills, skillFor, skillLabel } from './craftState.svelte';

  const c = $derived(app.char);
  const steps = $derived(c.crafting.steps);
  const skillOptions = $derived([{ value: '', label: `Tab's skill (${skillLabel(skillFor()?.id)})` }, ...craftSkills().map((s) => ({ value: s.id, label: skillLabel(s.id) }))]);
  /** Check results typed for a mundane item's week, by project; blank means taking 10. */
  let results = $state<Record<string, number | undefined>>({});
  const resultFor = (p: CraftProject) => results[p.id] ?? 10 + checkFor(p).total;
  const unit = (p: CraftProject, n: number) => (p.kind === 'magic' ? (n === 1 ? 'day' : 'days') : n === 1 ? 'week' : 'weeks');

  // Looking up an existing item (or a potion, scroll or wand of a spell) to craft.
  let pickerMode = $state<'gear' | ConsumableKind>('gear');
  /** A project for an item from the rules data: magic items are made with the tab's skill against their caster level. */
  function addFromItem(item: Item, cl: number) {
    c.crafting.projects.push({ ...make.craftProject(item.magic ? 'magic' : 'mundane'), name: item.name, price: item.price, cl: Math.max(1, cl), template: item });
  }
  /** The project whose price builder is open. */
  let building = $state<CraftProject | null>(null);
  function addCustom() {
    c.crafting.projects.push({ ...make.craftProject('magic'), build: { components: [make.craftComponent()], slotless: false, adjust: 0 } });
    building = c.crafting.projects[c.crafting.projects.length - 1];
  }

  function pay(p: CraftProject) {
    const cost = materialsCost(p);
    if (!payGp(c.currency.carried, cost)) return app.notify(`Not enough carried coins: the materials for ${p.name || 'this item'} cost ${gp(cost)}.`);
    p.paid = true;
    app.notify(`Paid ${gp(cost)} for materials.`, {
      label: 'Undo',
      run: () => {
        addGp(app.char.currency.carried, cost);
        p.paid = false;
      },
    });
  }
  function log(p: CraftProject) {
    const amount = sessionProgress(p, steps, resultFor(p));
    if (p.kind === 'mundane' && !amount) {
      p.sessions += 1;
      return app.notify(`A check of ${resultFor(p)} misses DC ${craftDc(p, steps)}: no progress this week. Failing by 5 or more also ruins half the materials.`);
    }
    logSession(p, amount);
    delete results[p.id];
    if (isComplete(p)) app.notify(`${p.name || 'The item'} is finished.`);
  }
  function finish(p: CraftProject) {
    c.items.push(craftedItem(p));
    p.done = true;
    app.notify(`${p.name || 'Crafted item'} added to Equipment.`);
  }

  const TIPS = [
    ['Kind', 'Magic item: one check against DC 5 + caster level, half the price in materials, a set pace per 8-hour day. Mundane item: a Craft check each week against the item\'s DC, a third of the price in materials.'],
    ['Price', 'The finished item\'s market price in gp.'],
    ['CL', 'Caster level of the magic item: its DC is 5 + this.'],
    ['Craft DC', 'The DC to make a mundane item (a longsword is 15, a masterwork component 20).'],
    ['DC ±', 'Added to the DC: +5 for each prerequisite you lack, +10 to work a mundane item faster.'],
    ['Skill', 'The skill rolled for this item, if not the one chosen for the tab.'],
    ['Pay materials', 'Takes the materials cost out of your carried coins, making change. Undo on the toast puts it back.'],
    ['Log 8 hours / Log a week', 'Adds a day\'s pace (magic) or a week\'s check × DC in silver (mundane) to the progress. A mundane week uses the check result typed beside it, or taking 10 if left alone.'],
    ['Worked / days', 'Market price done so far and sessions logged. Both can be typed over to correct them.'],
    ['Add to Equipment', 'Puts the finished item in your gear with its price and caster level. An item picked from the rules data keeps its weight, slot, aura and bonuses.'],
    ['+ Custom magic item / Price builder', 'Works out a new magic item\'s price from what it does (bonuses, spell effects, slot), using the Core Rulebook\'s pricing table. The project\'s price follows the build.'],
    ['Find item to craft', 'Looks up gear and magic items in the rules data and starts a project at their price and caster level. Switch the list to potions, scrolls or wands to make one from a spell at the standard price.'],
  ] as const;
</script>

<Section id="craftProjects" editable>
  {#snippet info()}
    <p>Items you are making. Each shows its DC against your check, what the materials cost, and how long is left at your current pace. Pay for the materials when you start, log each day (or week) of work, and add the item to Equipment when it is done.</p>
    <p>Potions and scrolls of 250 gp or less take 2 hours by the rules, and an item under 1,000 gp takes one day; a single logged day finishes those.</p>
    <InfoTips tips={TIPS} />
  {/snippet}
  <EditMode>
    {#snippet children(editing)}
      <DynamicList bind:items={c.crafting.projects} class="grid grid-cols-[minmax(0,1fr)] gap-2 @3xl:grid-cols-2" empty="Nothing in the works." dimmed={(p) => p.done}>
        {#snippet item(p)}
          {@const check = checkFor(p)}
          {@const dc = craftDc(p, steps)}
          {@const cost = materialsCost(p)}
          {@const per = sessionProgress(p, steps, resultFor(p))}
          {@const left = sessionsLeft(p, per)}
          {@const done = isComplete(p)}
          {@const need = dc - check.total}
          <div class="flex flex-col gap-1.5">
            <div class="grid grid-cols-[minmax(0,1fr)_6.5rem_5rem] gap-1.5">
              <Field label="Item"><input class="font-semibold" bind:value={p.name} placeholder="Belt of Giant Strength +2" aria-label="Item being crafted" /></Field>
              <Field label="Kind">
                <Select bind:value={p.kind} options={[{ value: 'magic' as const, label: 'Magic' }, { value: 'mundane' as const, label: 'Mundane' }]} aria-label="Kind of item" />
              </Field>
              <Field label={p.build ? 'Price (built)' : 'Price (gp)'}><NumInput bind:value={p.price} aria-label="Market price in gp" title={p.build ? 'Worked out by the price builder; open it to change what the item does' : undefined} /></Field>
            </div>
            {#if editing}
              <div class="grid grid-cols-[4rem_4rem_minmax(0,1fr)] gap-1.5">
                {#if p.kind === 'magic'}
                  <Field label="CL"><NumInput bind:value={p.cl} aria-label="Caster level" /></Field>
                {:else}
                  <Field label="Craft DC"><NumInput bind:value={p.dc} aria-label="Craft DC" /></Field>
                {/if}
                <Field label="DC ±"><NumInput bind:value={p.dcMod} signed aria-label="DC adjustment" title="+5 for each prerequisite you lack" /></Field>
                <Field label="Skill"><Select bind:value={p.skillId} options={skillOptions} aria-label="Skill for this item" /></Field>
              </div>
            {/if}
            <div class="flex flex-wrap items-stretch gap-1.5 text-center">
              <div class="stat" title={p.kind === 'magic' ? `5 + caster level ${p.cl}${p.dcMod ? ` ${fmt(p.dcMod)}` : ''}, plus steps that raise the DC` : `Craft DC ${p.dc}${p.dcMod ? ` ${fmt(p.dcMod)}` : ''}`}>
                <div class="stat-value text-lg">{dc}</div>
                <div class="field-label">DC</div>
              </div>
              <div class={['stat', { 'border-accent': need > 10 }]} title="{skillLabel(skillFor(p)?.id)} {fmt(check.total)}: taking 10 gives {10 + check.total}">
                <div class="stat-value text-lg">{need <= 1 ? 'Any' : need <= 10 ? 'Take 10' : need > 20 ? '—' : `${need}+`}</div>
                <div class="field-label">{need <= 1 ? 'roll succeeds' : need <= 10 ? 'succeeds' : need > 20 ? 'out of reach' : 'needed on d20'}</div>
              </div>
              <div class="stat" title={p.kind === 'magic' ? 'Half the market price' : 'A third of the market price'}>
                <div class="stat-value text-lg">{gp(cost)}</div>
                <div class="field-label">Materials</div>
              </div>
              <div class="stat" title={p.kind === 'magic' ? 'At your pace per 8-hour day' : `At ${resultFor(p)} × DC ${dc} silver a week`}>
                <div class="stat-value text-lg">{done ? 'Done' : left === null ? '—' : `${left} ${unit(p, left)}`}</div>
                <div class="field-label">{done ? `in ${p.sessions} ${unit(p, p.sessions)}` : 'left'}</div>
              </div>
            </div>
            <div class="flex flex-wrap items-center gap-2 text-sm">
              <div class="h-2 min-w-24 flex-1 overflow-hidden rounded-full border border-ink/30 print:hidden" role="progressbar" aria-label="Progress on {p.name || 'item'}" aria-valuemin={0} aria-valuemax={p.price} aria-valuenow={p.progress}>
                <div class="h-full bg-accent" style:width="{p.price > 0 ? Math.min(100, (p.progress / p.price) * 100) : 0}%"></div>
              </div>
              <NumInput class="w-20 text-right" bind:value={p.progress} aria-label="Market price worked so far" title="Market price worked so far, in gp" />
              <span class="whitespace-nowrap opacity-70">/ {gp(p.price)}</span>
              <NumInput class="w-12" bind:value={p.sessions} aria-label="Sessions logged" title={p.kind === 'magic' ? 'Days logged' : 'Weeks logged'} />
              <span class="opacity-70">{unit(p, p.sessions)}</span>
            </div>
            <div class="flex flex-wrap items-center gap-2 print:hidden">
              {#if p.build && !p.done}<button type="button" class="btn" title="Change what the item does and reprice it" onclick={() => (building = p)}>Price builder…</button>{/if}
              {#if p.done}
                <span class="text-sm opacity-70">In Equipment ✓</span>
              {:else}
                {#if p.paid}
                  <span class="text-sm opacity-70" title="Taken from carried coins">Materials paid ✓</span>
                {:else}
                  <button type="button" class="btn" disabled={!p.price} title="Take the materials cost out of carried coins" onclick={() => pay(p)}>Pay materials ({gp(cost)})</button>
                {/if}
                {#if done}
                  <button type="button" class="btn-primary" onclick={() => finish(p)}>Add to Equipment</button>
                {:else}
                  {#if p.kind === 'mundane'}
                    <label class="inline-flex items-center gap-1 text-sm" title="This week's Craft check result; left alone, it is taking 10">
                      <span class="field-label">Check</span>
                      <NumInput class="w-12" bind:value={() => resultFor(p), (v) => (results[p.id] = v)} aria-label="Check result this week" />
                    </label>
                  {/if}
                  <button type="button" class="btn" disabled={!p.price} onclick={() => log(p)}>{p.kind === 'magic' ? `Log 8 hours (+${gp(per)})` : `Log a week (+${gp(per)})`}</button>
                {/if}
              {/if}
            </div>
            {#if editing || p.notes.trim()}
              <textarea use:keepSize={`${p.id}:notes`} rows="1" class={['w-full text-xs', { 'print:hidden': !p.notes.trim() }]} bind:value={p.notes} placeholder="Notes (prerequisites, who is helping…)" aria-label="{p.name || 'Project'} notes"></textarea>
            {/if}
          </div>
        {/snippet}
        {#snippet tools()}
          <button type="button" class="add-btn" onclick={() => c.crafting.projects.push(make.craftProject('magic'))}>+ Magic item</button>
          <button type="button" class="add-btn" onclick={() => c.crafting.projects.push(make.craftProject('mundane'))}>+ Mundane item</button>
          <button type="button" class="add-btn" title="Work out a new magic item's price from what it does" onclick={addCustom}>+ Custom magic item</button>
          <Select
            class="w-40 text-sm"
            bind:value={pickerMode}
            options={[
              { value: 'gear' as const, label: 'Gear & magic items' },
              { value: 'potion' as const, label: 'Potions (by spell)' },
              { value: 'scroll' as const, label: 'Scrolls (by spell)' },
              { value: 'wand' as const, label: 'Wands (by spell)' },
            ]}
            aria-label="What to look up"
          />
          {#if pickerMode === 'gear'}
            <DbPicker kind="items" label="Find item to craft" onpick={(it) => addFromItem(itemFromDb(it), it.aura?.cl ?? 0)}>
              {#snippet detail(it)}{it.category}{it.slot ? ` · ${it.slot}` : ''}{it.aura ? ` · ${auraText(it.aura)}` : ''} · {it.price}{/snippet}
            </DbPicker>
          {:else}
            {@const kind = pickerMode}
            <DbPicker
              kind="spells"
              label="Find {kind} spell to craft"
              filter={(sp) => !!consumableSpec(sp, kind)}
              onpick={(sp) => {
                const spec = consumableSpec(sp, kind)!;
                addFromItem(consumableItem(kind, sp, spec), spec.casterLevel);
              }}
            >
              {#snippet detail(sp)}
                {@const spec = consumableSpec(sp, kind)}
                {#if spec}level {spec.level} · CL {spec.casterLevel} · {consumablePrice(kind, spec.level, spec.casterLevel).toLocaleString()} gp{/if}
              {/snippet}
            </DbPicker>
          {/if}
        {/snippet}
      </DynamicList>
    {/snippet}
  </EditMode>
  <CustomItemDialog bind:project={building} />
</Section>
