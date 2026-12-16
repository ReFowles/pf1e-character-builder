<script lang="ts">
  import Subsection from '../../lib/ui/Subsection.svelte';
  import { tick } from 'svelte';
  import { app } from '../../lib/state.svelte';
  import { theme } from '../../lib/theme.svelte';
  import { SECTION_BY_ID, SECTIONS, TAB_DEFS, type Tab } from '../../lib/sections';
  import { addBackgroundSkills, defaultUi } from '../../lib/model/defaults';
  import { addSpellBlock, removeSpellBlock, spellSectionId, spellSectionTitle } from '../../lib/spellBlocks';
  import { addCompanion, companionSectionId, companionTitle, removeCompanion } from '../../lib/companions';
  import Section from '../../lib/ui/Section.svelte';
  import InfoTips from '../../lib/ui/InfoTips.svelte';
  import Select, { opts } from '../../lib/ui/Select.svelte';
  import FormulaGuide from './FormulaGuide.svelte';
  import Glossary from './Glossary.svelte';
  import Compendium from './Compendium.svelte';
  import AboutDialog from '../../lib/ui/AboutDialog.svelte';
  import NumInput from '../../lib/ui/NumInput.svelte';
  import { prefs } from '../../lib/prefs.svelte';
  import { roll } from '../../lib/dice/rolls.svelte';
  import { POINT_BUY_BUDGETS } from '../../lib/rules/pointBuy';
  import { tour } from '../../lib/tour.svelte';

  let about: AboutDialog;
  const c = $derived(app.char);

  /** Sections listed under a tab; spell and companion sections come from the character. */
  const rowsFor = (tab: Tab): { id: string; title: string }[] =>
    tab === 'spells'
      ? c.spellcasting.map((b) => ({ id: spellSectionId(b), title: spellSectionTitle(c, b) }))
      : tab === 'companions'
        ? c.companions.map((x) => ({ id: companionSectionId(x), title: companionTitle(x) }))
        : app.mobileOrder(tab).map((id) => SECTION_BY_ID[id]);
  /** Tabs whose fixed sections can be reordered for small screens. */
  const reorderable = (tab: Tab) => tab !== 'spells' && tab !== 'companions' && SECTIONS.filter((s) => s.tab === tab).length > 1;
  let drag = $state<{ tab: Tab; from: number; over: number } | null>(null);
  const sheetTabs = $derived(app.tabs.filter((t) => t !== 'settings'));
</script>

<!-- Sections the character adds and removes (spellcasting blocks, companions): listed under their tab's checkbox while it is ticked. -->
{#snippet sectionList(label: string, rows: { key: string; title: string }[], noun: string, addLabel: string, onremove: (key: string) => void, onadd: () => void)}
  <div class="ml-6 flex flex-col gap-1 border-l border-ink/20 pl-3" role="group" aria-label={label}>
    <ul class="flex flex-col gap-1 text-sm">
      {#each rows as r (r.key)}
        <li class="flex items-center gap-1">
          {r.title}
          <button type="button" class="icon-btn size-5 text-accent" aria-label="Remove {r.title}" title="Remove this {noun}, with everything in it" onclick={() => onremove(r.key)}>✕</button>
        </li>
      {:else}
        <li class="italic opacity-60">None yet.</li>
      {/each}
    </ul>
    <button type="button" class="add-btn self-start" onclick={onadd}>+ {addLabel}</button>
  </div>
{/snippet}

<!-- Device and character settings as cards; never printed (see App.svelte). -->
<div class="grid items-start gap-3 sm:grid-cols-2">
  <div class="flex flex-col gap-3">
  <Section id="settings-help" title="Help & data">
    {#snippet info()}
      <p>Characters are saved in this browser only. Export a JSON backup before clearing site data or switching devices; import adds the file as a new character.</p>
      <InfoTips tips={[
        ['Export JSON', 'Downloads the current character as a backup file.'],
        ['Import JSON', 'Adds a character from a backup file as a new character; it never overwrites one.'],
        ['Export for Foundry VTT', 'Downloads the character as an actor for Foundry\'s Pathfinder 1e system. In Foundry, create an actor (character or NPC), right-click it in the sidebar and choose Import Data. It brings over ability scores, hit points, coins, classes, feats, traits, class abilities, gear, spells and skill ranks; the whole sheet is also written into the actor\'s notes as a stat block. Weapon attacks, race, languages and bonuses are not set up for you. This file cannot be imported back into the sheet: keep a JSON export as your backup.'],
        ['About & Licenses', 'Credits and the licenses of the rules data.'],
        ['Show Walkthrough Again', 'Replays the first-run tour of the sheet.'],
      ]} />
    {/snippet}
    <div class="flex flex-wrap gap-2">
      <button type="button" class="btn" onclick={() => app.exportJson()}>Export JSON (This Character)</button>
      <button type="button" class="btn" onclick={() => app.importJson()}>Import JSON (New Character)</button>
      <button type="button" class="btn" title="A Foundry VTT actor for the Pathfinder 1e system: in Foundry, create an actor, right-click it and choose Import Data" onclick={() => app.exportFoundry()}>Export for Foundry VTT</button>
      <button type="button" class="btn" onclick={() => about.open()}>About & Licenses</button>
      <button type="button" class="btn" onclick={() => tour.start()}>Show Walkthrough Again</button>
    </div>
    <p class="text-sm opacity-70">Characters are saved in this browser. Export a JSON backup before clearing site data or switching devices.</p>
  </Section>
  <Section id="settings-appearance" title="Appearance">
    {#snippet info()}
      <p>How the sheet looks on this device.</p>
      <InfoTips tips={[['Dark mode', 'Saved on this device. Printing always uses the light theme.']]} />
    {/snippet}
    <label class="flex items-center gap-2 text-sm" title="Saved on this device. Printing always uses the light theme.">
      <input type="checkbox" bind:checked={() => theme.dark, (v) => (theme.dark = v)} />
      Dark mode
    </label>
  </Section>
  <Section id="settings-dice" title="Dice">
    {#snippet info()}
      <p>Click initiative, saves, attacks, skills, ability modifiers or caster level to roll; weapons roll damage and criticals. Results go to the roll log (the d20 button on every tab). Saved on this device.</p>
      <InfoTips tips={[
        ['3D dice', 'Physics-based dice; loads about 2 MB the first time. Turning it off drops the 3D scene and rolls instantly.'],
        ['Dice colour', 'The colour of the 3D dice.'],
        ['Size (2–9)', 'How large the 3D dice appear.'],
        ['Test roll', 'Rolls 2d20+1d6 so you can see your settings.'],
      ]} />
    {/snippet}
    <p class="text-sm opacity-70">Click initiative, saves, attacks, skills, ability modifiers or caster level to roll; weapons roll damage and criticals. Results go to the roll log (the d20 button in the header). Saved on this device.</p>
    <label class="flex items-center gap-2 text-sm">
      <!-- Switching 3D off drops the dice scene and its canvas. -->
      <input type="checkbox" bind:checked={prefs.dice.threeD} onchange={(e) => !e.currentTarget.checked && import('../../lib/dice/three-d').then((m) => m.dispose3d())} />
      3D dice (physics-based, loads about 2 MB the first time)
    </label>
    <div class="flex flex-wrap items-end gap-3">
      <label class="field w-28">
        <input type="color" class="h-7 w-full cursor-pointer p-0.5" bind:value={prefs.dice.color} aria-label="Dice colour" />
        <span class="field-label">Dice colour</span>
      </label>
      <label class="field w-20">
        <NumInput bind:value={prefs.dice.scale} aria-label="Dice size (2 to 9)" />
        <span class="field-label">Size (2–9)</span>
      </label>
      <button type="button" class="btn h-7 self-start py-0" onclick={() => roll({ title: 'Test roll', notation: '2d20+1d6' })}>Test roll</button>
    </div>
  </Section>
  </div>
  <div class="flex flex-col gap-3">
  <Section id="settings-rules" title="Rules">
    {#snippet info()}
      <p>House rules and options for this character.</p>
      <InfoTips tips={[
        ['Experience track', 'Slow, medium or fast XP progression, or milestones if you do not track XP.'],
        ['Max hit points at first level', 'Your first level takes the full hit die instead of a roll.'],
        ['Hero points', 'Shows the Pathfinder Unchained-style luck pool under Readiness. Their count is kept while the rule is off.'],
        ['Gestalt', 'Each level advances two classes; a level takes the better hit die, BAB, saves and skill ranks of its two classes. Pick each level\'s second class in Classes → Level history.'],
        ['Point buy', 'Prices the base ability scores against a budget.'],
        ['Point buy budget / One free 18', 'The points you can spend; the free 18 lets one score reach 18 without paying for it.'],
        ["Richard's Point Buy", 'Variant costs: 11-14 cost 1 point each, 15-16 cost 2, 17-18 cost 3.'],
        ['Background skills', 'An optional rule from Pathfinder Unchained. Every level gives 2 more skill ranks that can only go into background skills: Appraise, Artistry, Craft, Handle Animal, Knowledge (engineering, geography, history, nobility), Linguistics, Lore, Perform, Profession and Sleight of Hand. Skills counts them apart from ordinary ranks and adds Artistry and Lore to the list. For a different number of ranks, add a bonus in Skills → Skill bonuses.'],
        ['Critical hits', 'Multiply the total: roll damage normally, then multiply the whole total (×2, ×3…). Multiply the dice: roll multiplied dice (×2 means twice as many dice), with the bonus multiplied too.'],
      ]} />
    {/snippet}
    <label class="field">
      <Select bind:value={c.xp.track} options={[...opts(['slow', 'medium', 'fast'] as const), { value: 'milestone' as const, label: 'Milestones (no XP)' }]} aria-label="Experience track" />
      <span class="field-label">Experience track</span>
    </label>
    <label class="flex items-center gap-2 text-sm">
      <input type="checkbox" bind:checked={c.maxHpFirstLevel} />
      Max hit points at first level
    </label>
    <label class="flex items-center gap-2 text-sm" title="Hero points (Pathfinder Unchained-style luck pool) show under Readiness. Their count is kept while the rule is off.">
      <input type="checkbox" bind:checked={c.heroPointsRule} />
      Hero points
    </label>
    <label class="flex items-center gap-2 text-sm" title="Pathfinder Unchained: 2 more skill ranks per level that only background skills can take, and the Artistry and Lore skills.">
      <input type="checkbox" checked={c.backgroundSkills} onchange={(e) => ((c.backgroundSkills = e.currentTarget.checked), c.backgroundSkills && addBackgroundSkills(c.skills))} />
      Background skills (2 extra ranks per level)
    </label>
    <label class="flex items-center gap-2 text-sm">
      <input type="checkbox" bind:checked={c.gestalt} />
      Gestalt (each level advances two classes)
    </label>
    {#if c.gestalt}
      <p class="text-xs opacity-70">Pick each level's second class in Classes → Level history. A level takes the better hit die, BAB, saves and skill ranks of its two classes.</p>
    {/if}
    <label class="flex items-center gap-2 text-sm">
      <input type="checkbox" bind:checked={c.pointBuy.enabled} />
      Point buy for base ability scores
    </label>
    {#if c.pointBuy.enabled}
      <div class="flex flex-wrap items-end gap-3">
        <label class="field w-56">
          <Select bind:value={c.pointBuy.budget} options={POINT_BUY_BUDGETS} aria-label="Point buy budget" />
          <span class="field-label">Point buy budget</span>
        </label>
        <!-- h-7 and self-start centre the checkboxes on the dropdown, not on its caption. -->
        <label class="flex h-7 items-center gap-2 self-start text-sm">
          <input type="checkbox" bind:checked={c.pointBuy.freeEighteen} />
          One free 18
        </label>
        <label class="flex h-7 items-center gap-2 self-start text-sm" title="11-14 cost 1 point each, 15-16 cost 2, 17-18 cost 3">
          <input type="checkbox" bind:checked={c.pointBuy.richard} />
          Richard's Point Buy
        </label>
      </div>
    {/if}
    <label class="field">
      <Select
        bind:value={c.critMode}
        options={[
          { value: 'total' as const, label: 'Multiply the total' },
          { value: 'dice' as const, label: 'Multiply the dice' },
        ]}
        aria-label="Critical hit rule"
      />
      <span class="field-label">Critical hits</span>
    </label>
    <p class="text-xs opacity-70">
      {c.critMode === 'total' ? 'Roll the damage normally, then multiply the whole total (×2, ×3…).' : 'Roll the dice multiplied (×2 means twice as many dice), with the bonus multiplied too.'}
    </p>
  </Section>
  <Section id="settings-tabs" title="Tabs">
    {#snippet info()}
      <p>Turn optional tabs on or off. Turning a tab off hides it; it does not delete what you entered.</p>
      <InfoTips tips={[
        ['Companions tab', 'Familiars, animal companions, eidolons… While it is ticked, the companions are listed under it: add one, or remove one with its ✕ (which deletes everything entered in it).'],
        ['Spells tab', 'Spellcasting sections for casters. While it is ticked, the sections are listed under it: add one, or remove one with its ✕ (which deletes everything entered in it).'],
        ['Crafting tab', 'Works out crafting checks, DCs, cost and time, and tracks items in progress.'],
        ['Mythic tab', 'Mythic tier, path abilities and the surge die.'],
        ['NPC sheet (experimental)', 'For characters the GM runs: adds a Stat Block tab that writes the sheet out like a Bestiary entry, offers the NPC classes (adept, aristocrat, commoner, expert, warrior) when picking a class, and shows a challenge rating where a player character has experience. Nothing is deleted when it is turned off.'],
      ]} />
    {/snippet}
    <label class="flex items-center gap-2 text-sm">
      <input type="checkbox" bind:checked={c.companionTab} />
      Companions tab (familiars, animal companions, eidolons…)
    </label>
    {#if c.companionTab}
      {@render sectionList('Companions', c.companions.map((x) => ({ key: x.id, title: companionTitle(x) })), 'companion', 'Companion', (id) => removeCompanion(c, id), () => addCompanion(c))}
    {/if}
    <label class="flex items-center gap-2 text-sm">
      <input type="checkbox" bind:checked={c.spellsTab} />
      Spells tab
    </label>
    {#if c.spellsTab}
      {@render sectionList('Spellcasting sections', c.spellcasting.map((b) => ({ key: b.id, title: spellSectionTitle(c, b) })), 'section', 'Spellcasting section', (id) => removeSpellBlock(c, id), () => addSpellBlock(c))}
    {/if}
    <label class="flex items-center gap-2 text-sm">
      <input type="checkbox" bind:checked={c.craftingTab} />
      Crafting tab (checks, cost, pace and progress for items you make)
    </label>
    <label class="flex items-center gap-2 text-sm">
      <input type="checkbox" bind:checked={c.mythic.enabled} />
      Mythic tab
    </label>
    <label class="flex items-center gap-2 text-sm" title="Adds a Stat Block tab and the NPC classes (adept, aristocrat, commoner, expert, warrior), and shows a challenge rating in place of experience">
      <input type="checkbox" bind:checked={c.npcMode} />
      NPC sheet (stat block, NPC classes, challenge rating)
      <span class="chip py-0 text-[0.6rem] uppercase" title="Still being worked out: expect changes, and check the stat block against your own rules">experimental</span>
    </label>
  </Section>
  </div>
</div>
<div class="mt-3">
  <Section id="settings-layout" title="Layout & print">
    {#snippet info()}
      <p>Hide a section on screen or leave it out of the printed sheet. Collapse sections with the chevron in their header. Drag ⠿ (or focus it and press ↑/↓) to change the order on phones and small screens.</p>
      <InfoTips tips={[
        ['Reset layout', 'Shows every section on screen and in print again, in the default order.'],
        ['⠿ drag handle', 'Drag (or focus it and press ↑/↓) to change the order on small screens.'],
        ['Screen / Print', 'Show the section on screen, and include it in the printed sheet.'],
        ['Whole tab', 'Leave the entire tab out of the printout.'],
      ]} />
    {/snippet}
    {#snippet actions()}
      <button
        type="button"
        class="head-btn px-2"
        title="Show every section on screen and in print again, in the default order"
        onclick={() => (c.ui = defaultUi())}>Reset layout</button
      >
    {/snippet}
    <p class="text-sm opacity-70">Hide a section on screen or leave it out of the printed sheet. Collapse sections with the chevron in their header. Drag ⠿ (or focus it and press ↑/↓) to change the order on phones and small screens.</p>
    <div class="grid gap-3 sm:grid-cols-2">
      {#each sheetTabs as tab (tab)}
        <Subsection name={tab} title="{TAB_DEFS[tab].label} tab" class="self-start">
        <table class="w-full text-sm">
          <thead>
            <tr>
              <th>Section</th>
              <th class="w-14 text-center">Screen</th>
              <th class="w-14 text-center">Print</th>
            </tr>
          </thead>
          <tbody>
            <tr class="border-b border-ink/10">
              <td class="italic">Whole tab</td>
              <td></td>
              <td class="text-center">
                <input
                  type="checkbox"
                  aria-label="Print {tab} tab"
                  checked={!app.section(`tab:${tab}`).printHidden}
                  onchange={(e) => app.setSection(`tab:${tab}`, { printHidden: !e.currentTarget.checked })}
                />
              </td>
            </tr>
            {#each rowsFor(tab) as s, i (s.id)}
              {@const ui = app.section(s.id)}
              <tr
                class={['border-b border-ink/10 last:border-b-0', drag?.tab === tab && drag.from === i && 'opacity-40', drag?.tab === tab && drag.over === i && drag.from !== i && 'bg-accent/15']}
                ondragover={(e) => {
                  if (drag?.tab !== tab) return;
                  e.preventDefault();
                  drag.over = i;
                }}
                ondrop={(e) => {
                  e.preventDefault();
                  if (drag?.tab === tab) app.moveSection(tab, drag.from, i);
                  drag = null;
                }}
              >
                <td>
                  {#if reorderable(tab)}
                    <button
                      type="button"
                      class="icon-btn mr-1 size-5 cursor-grab"
                      draggable="true"
                      aria-label="Move {s.title} (small-screen order)"
                      title="Drag to change the order on small screens"
                      ondragstart={(e) => {
                        drag = { tab, from: i, over: i };
                        e.dataTransfer!.effectAllowed = 'move';
                        e.dataTransfer!.setData('text/plain', s.id);
                        const row = (e.currentTarget as HTMLElement).closest('tr');
                        if (row) e.dataTransfer!.setDragImage(row, 0, 0);
                      }}
                      ondragend={() => (drag = null)}
                      onkeydown={(e) => {
                        const by = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
                        if (!by) return;
                        e.preventDefault();
                        app.moveSection(tab, i, i + by);
                        const btn = e.currentTarget;
                        tick().then(() => btn.focus());
                      }}>⠿</button
                    >
                  {/if}{s.title}
                </td>
                <td class="text-center">
                  <input type="checkbox" aria-label="Show {s.title} on screen" checked={!ui.hidden} onchange={(e) => app.setSection(s.id, { hidden: !e.currentTarget.checked })} />
                </td>
                <td class="text-center">
                  <input type="checkbox" aria-label="Print {s.title}" checked={!ui.printHidden} onchange={(e) => app.setSection(s.id, { printHidden: !e.currentTarget.checked })} />
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
        </Subsection>
      {/each}
    </div>
  </Section>
</div>
<div class="mt-3">
  <Compendium />
</div>
<div class="mt-3">
  <Glossary />
</div>
<div class="mt-3">
  <FormulaGuide />
</div>
<AboutDialog bind:this={about} />
