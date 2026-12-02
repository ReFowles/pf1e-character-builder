<script lang="ts">
  import { keepSize } from '../../lib/ui/keepSize.svelte';
  import { moveItem } from '../../lib/arrays';
  import { make } from '../../lib/model/defaults';
  import { SAVES, SAVE_NAMES, type ArmorPiece } from '../../lib/model/types';
  import { parseGp } from '../../lib/model/migrate';
  import { isMasterwork, plainPrice, storedAcp } from '../../lib/rules/gear';
  import { MATERIALS, materialOptions } from '../../lib/rules/materials';
  import { findSpecial } from '../../lib/rules/specials';
  import ItemSettingsDialog, { type SettingsTarget } from '../character/ItemSettingsDialog.svelte';
  import DurabilityFields from '../../lib/ui/DurabilityFields.svelte';
  import { app } from '../../lib/state.svelte';
  import Section from '../../lib/ui/Section.svelte';
  import EditHint from '../../lib/ui/EditHint.svelte';
  import DefenseStats from '../../lib/ui/DefenseStats.svelte';
  import NumInput from '../../lib/ui/NumInput.svelte';
  import DynamicTable from '../../lib/ui/DynamicTable.svelte';
  import BonusList from '../../lib/ui/BonusList.svelte';
  import NoteList from '../../lib/ui/NoteList.svelte';
  import DbPicker from '../../lib/ui/DbPicker.svelte';
  import EditMode from '../../lib/ui/EditMode.svelte';
  import BreakdownList from '../../lib/ui/BreakdownList.svelte';
  import { sortable } from '../../lib/ui/sortable';
  import { breakdown, fmt, notesTip, tipLines } from '../../lib/ui/format';
  import Select, { opts } from '../../lib/ui/Select.svelte';
  import InfoTips from '../../lib/ui/InfoTips.svelte';

  const c = $derived(app.char);
  /** The armor piece whose settings (special abilities) are open. */
  let settings = $state<SettingsTarget | null>(null);
  const d = $derived(app.d);
  const KEYS = ['ac', 'ac.armor', 'ac.shield', 'ac.natural', 'save', 'save.fort', 'save.ref', 'save.will', 'cmd', 'concealment'];
  const NOTE_KEYS = ['save', 'save.fort', 'save.ref', 'save.will', 'ac', 'cmd'];
  /** What a piece's material does to it, from the derived values. */
  const materialEffects = (a: ArmorPiece) => {
    const x = d.armor[a.id];
    if (!x || !a.material) return '';
    const effects = [
      x.weight !== a.weight && `${x.weight} lb`,
      x.category !== a.category && `counts as ${x.category}`,
      x.maxDex !== a.maxDex && x.maxDex !== null && `max Dex ${x.maxDex}`,
      `ACP ${x.checkPenalty}`,
      x.spellFailure !== a.spellFailure && `spell failure ${x.spellFailure}%`,
      x.dr && `DR ${x.dr}/—`,
    ].filter(Boolean);
    return `${MATERIALS[a.material].name}: ${effects.join(' · ')}`;
  };
  /** Stashing armor takes it off: it can't be worn while away. */
  function stash(a: ArmorPiece, away: boolean) {
    a.notCarried = away;
    if (away) a.equipped = false;
  }
  const concealTip = $derived(
    d.concealment.sources.length
      ? `Miss chance: the highest applies (they don't stack)\n${d.concealment.sources.map((x) => `${x.source} ${x.value}%`).join('\n')}`
      : 'Miss chance from concealment (blur 20%, displacement 50%). Macros can raise it with the concealment key.',
  );

  /** The hover tooltips of this section, spelled out for the ℹ popover (phones have no hover). */
  const TIPS = [
    ['Hardness and HP (Edit)', 'Hardness and hit points of the item. Leave them blank to use the default for its type, material and enhancement; the HP box on the left is hit points left. A damaged item shows "hp left/max" and is broken at half its hit points.'],
    ['Natural armor (field)', 'Base natural armor (race, form). Bonuses to it, such as an amulet of natural armor, go in the AC bonus list as Natural armor.'],
    ['Natural armor (total)', 'Hover for how the total is made up.'],
    ['Max Dex', "Highest Dex bonus to AC: the lowest of equipped armor, shield and your load's limit."],
    ['ACP', "Armor check penalty on Str- and Dex-based skills (*): equipped armor and shield together, or your load's penalty if worse."],
    ['Spell failure', 'Arcane spell failure: the sum of equipped armor and shield.'],
    ['Concealment', "Miss chance from concealment (blur 20%, displacement 50%). Macros can raise it with the concealment key. The highest source applies (they don't stack); hover lists each source."],
    ['Load', 'Carried weight against your carrying capacity (Equipment, Character tab). Medium and heavy loads cap Dex, add a check penalty and slow you.'],
    ['Eq', 'Equipped. Dropped armor is disabled: pick it up to wear it.'],
    ['Enh', 'Enhancement bonus.'],
    ['Mwk', 'Masterwork: armor check penalty 1 lower (+150 gp). Enhanced armor and some special materials are always masterwork, so the box is locked on. Outside Edit it shows as a Mwk tag.'],
    ['Material chip / Material', "The material's rules (hardness, armor check penalty, weight, price). With none picked, the choices are mithral, adamantine, darkwood, dragonhide."],
    ['ACP (armor row)', "Armor check penalty. Masterwork armor is 1 lower than the armor's listed penalty."],
    ['NP', 'Not proficient: armor check penalty also applies to attack rolls.'],
    ['Qty', 'How many you carry; weight and value count each. ×N next to the name shows a stack.'],
    ['gp', 'Includes masterwork (+150) and enhancement (bonus² × 1,000).'],
    ['Away', "Stashed (at camp, on a mount): can't be worn and its weight doesn't count."],
    ['CMD', 'Hover for the breakdown, flat-footed CMD and situational notes.'],
    ['DR (armor N/—)', 'From adamantine armor; stacks with nothing, so enter the higher DR/— if you have another.'],
    ['⋮⋮ handle', 'Drag to reorder.'],
  ] as const;
</script>

<Section id="defense" editable>
  {#snippet info()}
    <BreakdownList
      items={[
        { label: 'AC', total: d.ac.normal, signed: false },
        { label: 'Touch AC', total: d.ac.touch, signed: false },
        { label: 'Flat-footed AC', total: d.ac.flatFooted, signed: false },
        ...SAVES.map((s) => ({ label: SAVE_NAMES[s], total: d.saves[s] })),
        { label: 'CMD', total: d.cmd, signed: false },
      ]}
    />
    <p>Armor, shield and natural armor each total their own bonuses first, so an enhancement bonus to natural armor (amulet, barkskin) doesn't compete with one to armor. Pick Armor bonus, Shield bonus or Natural armor under "Applies to" for those.</p>
    <p>Concealment gives attackers a miss chance; the highest source applies.</p>
    <p>Touch AC ignores armor, shield and natural armor bonuses. Flat-footed AC loses Dex and dodge bonuses. Flat-footed CMD is {d.cmdFlatFooted}.</p>
    <p>Max Dex and armor check penalty use the worst of your armor, shield and carried load.</p>
    <p>In Edit mode, armor values (gp) appear and resistances can be dragged by ⋮⋮ to reorder.</p>
    <InfoTips tips={TIPS} />
  {/snippet}
  <EditMode>{#snippet children(editing)}
  <div class="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-ink/30 pb-1 text-sm">
    {#if editing}
      <label class="inline-flex items-center gap-1" title="Base natural armor (race, form). Bonuses to it, such as an amulet of natural armor, go in the AC bonus list as Natural armor.">
        <span class="field-label">Natural armor</span>
        <NumInput class="h-6 w-10" bind:value={c.naturalArmor} signed aria-label="Natural armor bonus" />
        {#if d.naturalArmor.total !== c.naturalArmor}<span class="tabular-nums opacity-70">= {fmt(d.naturalArmor.total)}</span>{/if}
      </label>
    {:else if d.naturalArmor.total}
      <span title={breakdown(d.naturalArmor)}><span class="field-label">Natural armor</span> {fmt(d.naturalArmor.total)}</span>
    {/if}
    {#if d.maxDex !== null}<span title="Highest Dex bonus to AC: the lowest of equipped armor, shield and your load's limit"><span class="field-label">Max Dex</span> {d.maxDex}</span>{/if}
    {#if d.acp}<span title="Armor check penalty on Str- and Dex-based skills (*): equipped armor and shield together, or your load's penalty if worse"><span class="field-label">ACP</span> {d.acp}</span>{/if}
    {#if d.spellFailure}<span title="Arcane spell failure: the sum of equipped armor and shield"><span class="field-label">Spell failure</span> {d.spellFailure}%</span>{/if}
    {#if editing}
      <label class="inline-flex items-center gap-1" title={concealTip}>
        <span class="field-label">Concealed</span>
        <NumInput class="h-6 w-10" bind:value={c.concealment} aria-label="Base concealment miss chance" />%
        {#if d.concealment.total !== c.concealment}<span class="tabular-nums opacity-70">= {d.concealment.total}%</span>{/if}
      </label>
    {:else}
      <span title={concealTip}><span class="field-label">Concealed</span> {d.concealment.total}%</span>
    {/if}
    <span class="ml-auto" title="Carried weight against your carrying capacity (Equipment, Character tab). Medium and heavy loads cap Dex, add a check penalty and slow you."><span class="field-label">Load</span> <span class="capitalize" class:text-accent={d.load !== 'light'}>{d.load}</span></span>
  </div>
  {/snippet}</EditMode>

  <EditMode>{#snippet children(editing)}
  <DynamicTable
    bind:items={c.armor}
    cols={editing ? 14 : 10}
    onadd={() => c.armor.push(make.armor(c.armor.some((a) => a.kind === 'armor') ? 'shield' : 'armor'))}
    addLabel="Armor / shield"
    empty="No armor or shield."
    detailPrints={(a) => !!a.notes.trim()}
    detailShows={(a) => editing || !!a.notes.trim()}
    hidden={(a) => a.hidden}
    dimmed={(a) => a.notCarried}
    toggleHidden={(a) => (a.hidden = !a.hidden)}
    cards
    printLabels={['Eq', 'Armor / shield', 'Kind', 'AC', 'Max Dex', 'ACP', 'ASF%', 'Category', 'NP', 'Wt']}
  >
    {#snippet head()}
      <th title="Equipped">Eq</th>
      {#if editing}<th class="text-center" title="Enhancement bonus">Enh</th><th class="text-center" title="Masterwork: armor check penalty 1 lower (enhanced armor always is)">Mwk</th>{/if}
      <th>Armor / shield</th>
      <th>Kind</th>
      <th class="text-center">AC</th>
      <th class="text-center">Max Dex</th>
      <th class="text-center">ACP</th>
      <th class="text-center">ASF%</th>
      <th>Category</th>
      <th class="text-center" title="Not proficient: armor check penalty also applies to attack rolls">NP</th>
      {#if editing}<th class="text-center" title="Quantity">Qty</th>{/if}
      <th class="text-center">Wt</th>
      {#if editing}<th class="text-center">gp</th>{/if}
    {/snippet}
    {#snippet row(a)}
      <td data-label="Eq" class="cell-fit text-center"><input type="checkbox" class="mx-auto block" bind:checked={a.equipped} disabled={a.notCarried} aria-label="Equipped" title={a.notCarried ? 'Dropped: pick it up to wear it' : undefined} /></td>
      {#if editing}
        <td data-label="Enh" class="cell-fit w-11"><NumInput bind:value={a.enhancement} signed aria-label="Enhancement" /></td>
        <td data-label="Mwk" class="cell-fit text-center">
          <input
            type="checkbox"
            class="mx-auto block"
            disabled={a.enhancement > 0 || !!(a.material && MATERIALS[a.material].masterwork)}
            bind:checked={() => isMasterwork(a), (v) => (a.masterwork = v)}
            aria-label="Masterwork"
            title={a.enhancement > 0 ? 'Enhanced armor is always masterwork' : 'Masterwork: armor check penalty 1 lower, +150 gp'}
          />
        </td>
      {/if}
      <td data-label="Armor / shield" class="min-w-32">
        <div class="flex items-center gap-1">
          {#if !editing && a.enhancement}<span class="font-semibold tabular-nums" title="Enhancement bonus">{fmt(a.enhancement)}</span>{:else if !editing && a.masterwork}<span class="text-xs font-semibold" title="Masterwork: armor check penalty 1 lower">Mwk</span>{/if}
          <input class="w-full" bind:value={a.name} aria-label="Name" />
          {#if !editing && a.quantity > 1}<span class="text-sm whitespace-nowrap tabular-nums opacity-70" title="Quantity">×{a.quantity}</span>{/if}
          {#if !editing && a.material}<span class="chip shrink-0 py-0 text-[0.65rem]" title={materialEffects(a)}>{MATERIALS[a.material].name.toLowerCase()}</span>{/if}
          {#if !editing}{#each a.specials as sp (sp.id)}{#if sp.name.trim()}<span class="chip shrink-0 py-0 text-[0.65rem]" title={findSpecial(sp.name, a.kind)?.summary}>{sp.name.toLowerCase()}</span>{/if}{/each}{/if}
          {#if !editing && d.armor[a.id]}<DurabilityFields item={a} d={d.armor[a.id].durability} name={a.name || 'Armor'} editing={false} />{/if}
        </div>
      </td>
      <td data-label="Kind">
        <Select bind:value={a.kind} options={opts(['armor', 'shield'] as const)} aria-label="Kind" />
      </td>
      <td data-label="AC" class="cell-fit w-11"><NumInput bind:value={a.acBonus} signed aria-label="AC bonus" /></td>
      <td data-label="Max Dex" class="cell-fit w-12">
        <input
          class="num"
          aria-label="Max Dex (blank for none)"
          value={a.maxDex ?? ''}
          placeholder="—"
          onchange={(e) => {
            const v = e.currentTarget.value.trim();
            a.maxDex = v === '' || !Number.isFinite(Number(v)) ? null : Number(v);
          }}
        />
      </td>
      <td data-label="ACP" class="cell-fit w-11"><NumInput bind:value={() => d.armor[a.id]?.checkPenalty ?? a.checkPenalty, (v) => (a.checkPenalty = storedAcp(v, a))} aria-label="Armor check penalty" title={isMasterwork(a) ? 'Masterwork: 1 lower than the armor’s listed penalty' : ''} /></td>
      <td data-label="ASF%" class="cell-fit w-11"><NumInput bind:value={a.spellFailure} aria-label="Arcane spell failure" /></td>
      <td data-label="Category" class="w-24"><input class="w-full" list="armor-categories" bind:value={a.category} aria-label="Category" /></td>
      <td data-label="NP" class="cell-fit text-center"><input type="checkbox" class="mx-auto block" bind:checked={a.nonProficient} aria-label="Not proficient" title="Not proficient: armor check penalty also applies to attack rolls" /></td>
      {#if editing}<td data-label="Qty" class="cell-fit w-10"><NumInput bind:value={a.quantity} aria-label="Quantity" title="How many you carry; weight and value count each" /></td>{/if}
      <td data-label="Wt" class="cell-fit w-12"><NumInput bind:value={a.weight} aria-label="Weight" /></td>
      {#if editing}<td data-label="gp" class="cell-fit w-14"><NumInput bind:value={() => d.armor[a.id]?.value ?? a.price, (v) => (a.price = plainPrice(v, a, 'armor'))} aria-label="Value in gp" title="Includes masterwork (+150) and enhancement (bonus² × 1,000)" /></td>{/if}
    {/snippet}
    {#snippet detail(a)}
      {#if editing}
        <div class="mb-0.5 flex flex-wrap items-center gap-3 text-xs">
          <label class="inline-flex items-center gap-1" title="Stashed (at camp, on a mount): can't be worn and its weight doesn't count">
            <input type="checkbox" checked={a.notCarried} onchange={(e) => stash(a, e.currentTarget.checked)} />Away
          </label>
          <label class="inline-flex items-center gap-1">
            <span class="field-label">Material</span>
            <Select class="h-6 w-32 text-xs" bind:value={a.material} options={materialOptions(a.kind)} aria-label="{a.name || 'Armor'} material" title={a.material ? MATERIALS[a.material].summary : 'Special material (mithral, adamantine, darkwood, dragonhide)'} />
          </label>
          {#if a.material}<span class="opacity-70">{materialEffects(a)}</span>{/if}
          <button type="button" class="btn py-0 text-xs" title="Fortification, glamered, spell resistance…: priced as extra enhancement or a flat amount" onclick={() => (settings = { kind: 'armor', piece: a })}>Special abilities{a.specials.length ? ` (${a.specials.length})` : ''}…</button>
          {#if d.armor[a.id]}<DurabilityFields item={a} d={d.armor[a.id].durability} name={a.name || 'Armor'} editing />{/if}
        </div>
      {/if}
      <textarea use:keepSize={`${a.id}:notes`} rows="1" class="w-full text-xs" bind:value={a.notes} placeholder="Notes (special materials, abilities…)" aria-label="{a.name || 'Armor'} notes"></textarea>
    {/snippet}
    {#snippet tools()}
      <DbPicker
        kind="items"
        label="Find armor or shield"
        filter={(it) => !!it.armor}
        onpick={(it) =>
          c.armor.push({
            ...make.armor(it.armor!.kind),
            name: it.name,
            acBonus: it.armor!.ac,
            maxDex: it.armor!.maxDex,
            checkPenalty: it.armor!.acp,
            spellFailure: it.armor!.asf,
            category: it.armor!.category,
            weight: it.weight,
            price: parseGp(it.price),
          })}
      >
        {#snippet detail(it)}+{it.armor?.ac} {it.armor?.category} · max Dex {it.armor?.maxDex ?? '—'} · ACP {it.armor?.acp} · {it.weight} lb{/snippet}
      </DbPicker>
    {/snippet}
  </DynamicTable>
  {/snippet}</EditMode>
  <datalist id="armor-categories">
    <option value="light"></option><option value="medium"></option><option value="heavy"></option>
    <option value="buckler"></option><option value="light shield"></option><option value="heavy shield"></option><option value="tower"></option>
  </datalist>

  <DefenseStats ac={d.ac} saves={d.saves} saveDice={d.saveDice} notes={d.notes} />
  <div class="grid grid-cols-3 gap-1 px-1">
    <div class="stat" title={tipLines(breakdown(d.cmd), `Flat-footed CMD: ${d.cmdFlatFooted}`, notesTip(d.notes.cmd))}>
      <div class="stat-value text-2xl">{d.cmd.total}{#if d.notes.cmd.length}<sup class="ml-0.5 text-xs font-normal opacity-60" aria-label="has situational notes">†</sup>{/if}</div>
      <div class="field-label">CMD <span class="normal-case">(FF {d.cmdFlatFooted})</span></div>
    </div>
    <div class="stat">
      <NumInput class="stat-value h-8 w-20 text-2xl" bind:value={c.spellResistance} aria-label="Spell resistance" />
      <div class="field-label">Spell resist.</div>
    </div>
    <div class="stat">
      <input class="stat-value h-8 w-24 text-center text-2xl" bind:value={c.damageReduction} placeholder="—" aria-label="Damage reduction" />
      <div class="field-label">DR{#if d.armorDr}<span class="normal-case" title="From adamantine armor; stacks with nothing, so enter the higher DR/— if you have another"> (armor {d.armorDr}/—)</span>{/if}</div>
    </div>
  </div>

  <EditMode>
    {#snippet children(editing)}
      <BonusList keys={KEYS} label="AC / save bonuses" placeholder="Source (e.g. Ring of protection)" />
      <NoteList keys={NOTE_KEYS} placeholder="+2 vs poison" />

      <div class="mt-auto flex flex-col border-t border-ink/30 pt-1">
        <span class="field-label">Resistances & immunities</span>
        <div class="flex flex-wrap items-center gap-1" use:sortable={{ onmove: (from, to) => moveItem(c.resistances, from, to) }}>
          {#each c.resistances as r, i (r.id)}
            {#if editing}
              <span class="chip" data-sort-index={i}>
                <span class="-ml-0.5 cursor-grab touch-none text-xs opacity-40 select-none hover:opacity-80 print:hidden" data-sort-handle title="Drag to reorder" aria-hidden="true">⋮⋮</span>
                <input class="chip-input" bind:value={r.name} placeholder="fire 10" aria-label="Resistance or immunity" />
                <button type="button" class="print:hidden" aria-label="Remove resistance" onclick={() => c.resistances.splice(i, 1)}>×</button>
              </span>
            {:else}
              <span class="chip">{r.name}</span>
            {/if}
          {:else}
            {#if !editing}<span class="text-sm italic opacity-40 print:hidden">None<EditHint /></span>{/if}
          {/each}
          {#if editing}
            <button type="button" class="add-btn print:hidden" onclick={() => c.resistances.push(make.resistance())}>+ Resistance</button>
          {/if}
          <span class="chip hidden w-24 print:inline-flex">&nbsp;</span>
        </div>
      </div>
    {/snippet}
  </EditMode>
  <ItemSettingsDialog bind:target={settings} />
</Section>
