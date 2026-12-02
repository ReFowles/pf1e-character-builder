<script lang="ts">
  import Subsection from '../../lib/ui/Subsection.svelte';
  import { UNARMED_CLASSES, classGrantsFlurry, classGrantsUnarmed, ensureUnarmed, hasUnarmedSource, removeUnarmed } from '../../lib/rules/unarmed';
  import { fromClass, removeClassUses } from '../../lib/rules/featureUses';
  import { classKnowledges, make } from '../../lib/model/defaults';
  import { toggle } from '../../lib/arrays';
  import type { ClassDef, LevelEntry } from '../../lib/model/types';
  import { crFromLevels, xpForCr } from '../../lib/rules/statBlock';
  import { CLASS_PRESETS, findPreset, presetFromDb, type ClassPreset } from '../../lib/rules/classPresets';
  import { eligibleCastingClasses, levelSpellAdvance, prestigeLevelOf } from '../../lib/rules/prestige';
  import { levelClassIds } from '../../lib/rules/gestalt';
  import { loadDb } from '../../lib/db';
  import { subtypeKey } from '../../lib/rules/skills';
  import { app } from '../../lib/state.svelte';
  import Section from '../../lib/ui/Section.svelte';
  import InfoTips from '../../lib/ui/InfoTips.svelte';
  import NumInput from '../../lib/ui/NumInput.svelte';
  import SaveToggles from '../../lib/ui/SaveToggles.svelte';
  import EditMode from '../../lib/ui/EditMode.svelte';
  import Select, { opts } from '../../lib/ui/Select.svelte';
  import Combobox from '../../lib/ui/Combobox.svelte';
  import { classOptions } from '../../lib/ui/options';
  import TableProperties from '@lucide/svelte/icons/table-properties';
  import ListChecks from '@lucide/svelte/icons/list-checks';
  import { classDialogs } from './classDialogs.svelte';

  // Base and unchained presets are built in; prestige (and any extra base) classes come from the bundled database on first open.
  let dbPresets = $state<ClassPreset[]>([]);
  let dbLoading = false;
  function loadClassDb() {
    if (dbLoading || dbPresets.length) return;
    dbLoading = true;
    loadDb('classes')
      .then((rows) => (dbPresets = rows.map(presetFromDb).filter((p) => !CLASS_PRESETS.some((x) => x.id === p.id || x.name.toLowerCase() === p.name.toLowerCase()))))
      .catch(() => (dbLoading = false));
  }
  const GROUPS = ['NPC', 'Base', 'Unchained', 'Prestige'];
  const groupOf = (p: ClassPreset) => (p.npc ? 'NPC' : p.prestige ? 'Prestige' : /unchained/i.test(p.id) ? 'Unchained' : 'Base');
  const CLASS_OPTIONS = $derived(
    [...CLASS_PRESETS, ...dbPresets]
      // The NPC classes are offered on NPC sheets only.
      .filter((p) => !p.npc || app.char.npcMode)
      .map((p) => ({ value: p.name, group: groupOf(p), title: p.source }))
      .sort((a, b) => GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group) || a.value.localeCompare(b.value)),
  );

  const c = $derived(app.char);
  const d = $derived(app.d);
  const ready = $derived(d.xpNext !== null && c.xp.current >= d.xpNext);
  let newLevelClass = $state('');
  let newGestaltClass = $state('');
  /** Class the + Level button adds: the chosen one, else the favored class, else the first. */
  const newLevelId = $derived(newLevelClass || c.favoredClassIds[0] || c.classes[0]?.id);
  const BAB_LABEL = { full: 'full BAB', '3/4': '¾ BAB', '1/2': '½ BAB' };
  const showProgression = (id: string) => classDialogs.showProgression(id);
  const showLevelUp = (i: number) => classDialogs.showLevelUp(i);

  /** Add Knowledge rows for any knowledge class skills not already on the sheet. */
  function ensureKnowledgeRows(classSkills: string[]) {
    for (const sub of classKnowledges(classSkills)) {
      if (c.skills.some((s) => s.skill === 'knowledge' && subtypeKey(s.subtype) === sub)) continue;
      const blank = c.skills.find((s) => s.skill === 'knowledge' && !s.subtype?.trim() && !s.ranks);
      if (blank) {
        blank.subtype = sub;
        continue;
      }
      const last = c.skills.findLastIndex((s) => s.skill === 'knowledge');
      c.skills.splice(last + 1, 0, make.skill('knowledge', sub));
    }
  }

  function applyPreset(k: ClassDef, preset: ClassPreset) {
    Object.assign(k, {
      name: preset.name,
      presetId: preset.id,
      hd: preset.hd,
      bab: preset.bab,
      goodSaves: [...preset.goodSaves],
      skillRanks: preset.skillRanks,
      classSkills: [...preset.classSkills],
      castingAbility: preset.castingAbility,
      prestige: !!preset.prestige,
      spellType: preset.spellType,
      castingAdvance: preset.castingAdvance ? { which: preset.castingAdvance.which, levels: [...preset.castingAdvance.levels] } : undefined,
    });
    ensureKnowledgeRows(preset.classSkills);
    if (preset.id in UNARMED_CLASSES && ensureUnarmed(c)) app.notify(`${preset.name}: unarmed strike added to Offense`);
    // Prestige levels already taken pick up the class's spellcasting advancement.
    c.levels.forEach((l, i) => {
      if (levelClassIds(c, l).includes(k.id)) l.spellAdvance = levelSpellAdvance(c, i);
    });
  }

  function onName(k: ClassDef) {
    const preset = findPreset(k.name, dbPresets);
    if (!preset || preset.id === k.presetId) return;
    // Another class's archetypes don't apply.
    if (k.presetId) k.archetypes = [];
    applyPreset(k, preset);
    showProgression(k.id);
  }

  /** Casting classes a level can advance, with the table's suggestion marked. */
  function advanceOptions(l: LevelEntry, i: number) {
    // Either side of a gestalt level can be the prestige class.
    const k = levelClassIds(c, l)
      .map((id) => c.classes.find((x) => x.id === id))
      .find((x) => x?.castingAdvance);
    if (!k?.castingAdvance) return null;
    const eligible = eligibleCastingClasses(c, k.castingAdvance);
    return { eligible, byTable: k.castingAdvance.levels.includes(prestigeLevelOf(c, i, k.id)), k };
  }
  const toggleAdvance = (l: LevelEntry, id: string) => (l.spellAdvance = toggle(l.spellAdvance, id));
  const hasPrestigeCasting = $derived(c.classes.some((k) => k.castingAdvance) && c.spellcasting.some((b) => b.classId));

  function addClass() {
    const k = make.classDef();
    c.classes.push(k);
    if (!c.favoredClassIds.length) c.favoredClassIds = [k.id];
    newLevelClass = k.id;
  }

  function removeClass(i: number) {
    const k = c.classes[i];
    const taken = c.levels.filter((l) => l.classId === k.id).length;
    if (taken && !confirm(`Remove ${k.name || 'this class'} and its ${taken} level(s)?`)) return;
    c.levels = c.levels.filter((l) => l.classId !== k.id);
    c.classes.splice(i, 1);
    c.favoredClassIds = c.favoredClassIds.filter((id) => id !== k.id);
    // Its tracked abilities and pools (Rage, Ki Pool) stay unless you say so.
    const left = fromClass(c, k.id);
    // Its unarmed strike row too, unless another class or Improved Unarmed Strike still improves it.
    const unarmed = (classGrantsUnarmed(k) || classGrantsFlurry(k)) && !hasUnarmedSource(c) && c.weapons.some((w) => w.unarmed);
    const n = left.abilities.length + left.pools.length + +unarmed;
    if (n) {
      const names = [...left.abilities, ...left.pools].map((x) => x.name).concat(unarmed ? ['Unarmed strike'] : []).join(', ');
      app.notify(`${k.name || 'The class'} removed. Its tracked abilities stay: ${names}.`, {
        label: `Remove ${n === 1 ? 'it' : `all ${n}`}`,
        run: () => {
          removeClassUses(app.char, k.id);
          if (unarmed) removeUnarmed(app.char);
        },
      });
    }
  }

  function addLevel() {
    const id = newLevelId;
    if (!id) return;
    const l = make.level(id);
    if (c.gestalt && newGestaltClass !== id) l.gestaltClassId = newGestaltClass;
    c.levels.push(l);
    l.spellAdvance = levelSpellAdvance(c, c.levels.length - 1);
    showLevelUp(c.levels.length - 1);
  }
  const onLevelClass = (l: LevelEntry, i: number) => (l.spellAdvance = levelSpellAdvance(c, i));
  /** Gestalt side choices: none, or any class other than the level's own. */
  const gestaltOptions = (mainId: string | undefined) => classOptions(c.classes.filter((k) => k.id !== mainId), { value: '', label: '—' });

  const className = (id: string) => c.classes.find((k) => k.id === id)?.name || '—';
  const toggleFavored = (id: string) => (c.favoredClassIds = toggle(c.favoredClassIds, id));

  // Named "other" FCBs already used, offered as choices on every favored level.
  const knownOther = $derived.by(() => {
    const seen = new Map<string, string>();
    for (const l of c.levels)
      if (l.fcb.kind === 'other' && l.fcb.label.trim() && !seen.has(l.fcb.label.trim())) seen.set(l.fcb.label.trim(), l.fcb.amount || '1');
    return [...seen].map(([label, amount]) => ({ label, amount }));
  });

  // A new "other" FCB is typed into a local draft and committed on blur/Enter,
  // so the character (and every dropdown built from it) doesn't change mid-typing.
  let drafts = $state<Record<string, { label: string; amount: string }>>({});

  const fcbValue = (l: LevelEntry) =>
    drafts[l.id] || (l.fcb.kind === 'other' && !l.fcb.label.trim())
      ? 'new'
      : l.fcb.kind !== 'other'
        ? l.fcb.kind
        : `other:${l.fcb.label.trim()}`;

  function commitDraft(l: LevelEntry) {
    const d = drafts[l.id];
    if (!d) return;
    if (d.label.trim()) l.fcb = { kind: 'other', label: d.label.trim(), amount: d.amount.trim() || '1' };
    delete drafts[l.id];
  }

  function setFcb(l: LevelEntry, v: string) {
    delete drafts[l.id];
    if (v === 'hp' || v === 'skill') l.fcb = { kind: v, label: '', amount: '' };
    else if (v === 'new') drafts[l.id] = { label: '', amount: '1' };
    else {
      const o = knownOther.find((x) => `other:${x.label}` === v)!;
      l.fcb = { kind: 'other', label: o.label, amount: o.amount };
    }
  }

  /** The hover tooltips of this section, spelled out for the ℹ popover (phones have no hover). */
  const TIPS = [
    ['Level checklist button', "Opens the level-up checklist for your current level (the table's row button opens it for that level)."],
    ['Experience target', 'The next level\'s experience threshold for your XP track (change the track in Settings).'],
    ['FC (favored class)', 'Marks a favored class. A favored prestige class needs the Favored Prestige Class feat.'],
    ['Class level', 'Your levels in that class. When prestige advancement raises the caster level above it, hover shows the caster level.'],
    ['PrC badge', 'Marks a prestige class.'],
    ['Archetypes line', "The class's archetypes."],
    ['Class progression table button', "Opens the class's progression table."],
    ['Skill ranks per level', 'Ranks per level for the class (before Int modifier).'],
    ['Gestalt', 'Second class taken at this level (gestalt games only).'],
    ['FCB', 'Favored class bonus taken this level. Amount gained this level, e.g. 1/3 (fractions add up across levels).'],
    ['Spellcasting', 'Casting classes this level advances by one caster level.'],
    ['Max (1st level HP)', 'Max HP at 1st level (change in Settings).'],
    ['Spell advancement: table / feat / —', 'table = advances by the class table; feat = extra advancement (Prestigious Spellcaster); — = no spellcasting advancement at this level.'],
    ['Level-up checklist button', 'Opens that level\'s checklist.'],
    ['FCB totals', 'Hover a total to see the rounded-down bonus the fractions give (e.g. total 2/3 → +0, 4/3 → +1).'],
  ] as const;
</script>

<Section id="classes" editable>
  {#snippet info()}
    <p><strong>Level</strong> is the total of all class levels. The experience target follows the {c.xp.track === 'milestone' ? 'milestone setting, which hides experience entirely' : `${c.xp.track} track`} (change it in Settings).</p>
    <p><strong>Hit points</strong> per level are entered in Level history (Edit mode); 1st level takes the maximum when Settings say so. Each level adds at least 1 HP after Con.</p>
    <p><strong>Skill ranks</strong> per level are the class's ranks + Int modifier (minimum 1), plus +1 for each favored class skill bonus.</p>
    <p><strong>Favored class bonuses</strong> only count on levels taken in a favored class (★). Half-elves (Multitalented) and the Favored Prestige Class feat allow a second ★. Fractional "other" bonuses add up as entered and round down when used.</p>
    {#if c.gestalt}<p><strong>Gestalt</strong> (Settings): each level can add a second class. The level takes the better hit die, BAB, saves and skill ranks of the two, gets both classes' skills and features, and earns one favored class bonus if either side is favored. A class can't be taken on both sides.</p>{/if}
    <p><strong>Progression table</strong>: the table button beside a class name shows its levels, features and spells per day, with your levels highlighted. Pick archetypes there; they replace the features they change. <strong>+ Level</strong> opens a checklist of what to update (hit points, skill ranks, feats, ability scores, class features).</p>
    <p><strong>Prestige classes</strong> are in the class list under Prestige. Levels that grant "+1 level of existing spellcasting class" are ticked in Level history by the class table; tick an extra level for the Prestigious Spellcaster feat. Each tick adds one caster level (and spells per day) to that class's spells section.</p>
    <InfoTips tips={TIPS} />
  {/snippet}
  <EditMode>
  {#snippet children(editing)}
  <div class="flex items-center gap-3 border-b border-ink/20 pb-2">
    <div class="stat">
      <div class="stat-value text-lg">{d.level}</div>
      <div class="field-label">Level</div>
    </div>
    {#if c.levels.length}
      <button type="button" class="icon-btn opacity-60 hover:opacity-100 print:hidden" title="Level {c.levels.length} checklist" aria-label="Level {c.levels.length} checklist" onclick={() => showLevelUp(c.levels.length - 1)}><ListChecks size={16} /></button>
    {/if}
    {#if c.npcMode}
      {@const cr = c.npc.cr.trim() || crFromLevels(c.classes.map((k) => ({ name: k.name, levels: d.classLevels[k.id] ?? 0 })))}
      <div class="stat ml-auto" title="Challenge rating: class levels − 1, or − 2 for NPC classes only. Type your own on the Stat Block tab.">
        <div class="stat-value text-lg">{cr || '—'}</div>
        <div class="field-label">CR{xpForCr(cr) !== null ? ` · ${xpForCr(cr)!.toLocaleString()} XP` : ''}</div>
      </div>
    {:else if c.xp.track !== 'milestone'}
      <div class="flex flex-1 flex-col items-end">
        <div class="flex items-center justify-end gap-1">
          <!-- On paper: an empty box to write the running total in, like the coin boxes. -->
          <div class="rounded-sm print:border print:border-ink/40">
            <NumInput class="w-28 text-right print:invisible" bind:value={c.xp.current} aria-label="Current experience" />
          </div>
          <span class="opacity-60">/</span>
          <span class="tabular-nums" title="{c.xp.track} track (change in Settings)">{d.xpNext?.toLocaleString() ?? '—'}</span>
        </div>
        <span class="field-label">
          Experience
          {#if ready}<span class="ml-1 rounded-sm bg-gold px-1 text-paper normal-case">Level up!</span>{/if}
        </span>
      </div>
    {/if}
  </div>

  <div class="overflow-x-auto">
    <table class="dyn-table keep-table">
      <thead>
        <tr>
          <th title="Favored class">FC</th>
          <th class="text-center">Lv</th>
          <th>Class</th>
          {#if editing}
            <th></th>
          {:else}
            <th colspan="4" class="pl-2">Progression</th>
          {/if}
        </tr>
      </thead>
      <tbody>
        {#each c.classes as k, i (k.id)}
          {@const fav = c.favoredClassIds.includes(k.id)}
          <tr>
            <td class="w-6 text-center align-middle">
              <button
                type="button"
                class={['text-lg leading-none', fav ? 'text-gold' : 'opacity-25 hover:opacity-60 print:invisible']}
                aria-pressed={fav}
                aria-label="Favored class: {k.name || 'unnamed'}"
                title={k.prestige ? 'Favored prestige class (needs the Favored Prestige Class feat)' : 'Favored class'}
                onclick={() => toggleFavored(k.id)}>★</button
              >
            </td>
            <td class="w-8 text-center align-middle font-bold tabular-nums" title={app.d.castingLevels[k.id] !== app.d.classLevels[k.id] ? `Caster level ${app.d.castingLevels[k.id]} with prestige advancement` : undefined}>{app.d.classLevels[k.id] ?? 0}</td>
            <td>
              <!-- The table button centres on the name and its archetype line together. -->
              <div class="flex items-center gap-1">
                <div class="min-w-0 flex-1">
                  <div class="flex items-center gap-1">
                    <Combobox class="w-full min-w-0 font-semibold" bind:value={k.name} options={CLASS_OPTIONS} onopen={loadClassDb} oncommit={() => onName(k)} placeholder="Class name" aria-label="Class name" />
                    {#if k.prestige}<span class="rounded-sm bg-ink/10 px-1 text-[0.6rem] uppercase" title="Prestige class">PrC</span>{/if}
                  </div>
                  {#if k.archetypes.length}<div class="pl-1 text-xs opacity-70" title="Archetypes">{k.archetypes.join(', ')}</div>{/if}
                </div>
                {#if k.name.trim()}
                  <button type="button" class="icon-btn shrink-0 opacity-60 hover:opacity-100 print:hidden" title="Class progression table" aria-label="{k.name} progression table" onclick={() => showProgression(k.id)}><TableProperties size={15} /></button>
                {/if}
              </div>
            </td>
            {#if editing}
              <td class="w-6"><button type="button" class="icon-btn text-accent" aria-label="Remove class" onclick={() => removeClass(i)}>✕</button></td>
            {:else}
              <!-- Separate cells so the bullets line up across classes. -->
              <td class="progression pl-2">d{k.hd}</td>
              <td class="progression">{BAB_LABEL[k.bab]}</td>
              <td class="progression">{k.goodSaves.map((s) => s[0].toUpperCase()).join('') || '—'}</td>
              <td class="progression">{k.skillRanks}+Int</td>
            {/if}
          </tr>
          {#if editing}
            <!-- Progression controls on their own line so the class name keeps its width in a narrow card. -->
            <tr>
              <td></td>
              <td></td>
              <td colspan="2" class="pb-2">
                <div class="flex flex-wrap items-end gap-2">
                  <label class="field w-16">
                    <Select bind:value={k.hd} options={opts([6, 8, 10, 12] as const, (hd) => `d${hd}`)} aria-label="Hit die" />
                    <span class="field-label">HD</span>
                  </label>
                  <label class="field w-16">
                    <Select
                      bind:value={k.bab}
                      options={[
                        { value: 'full' as const, label: 'Full' },
                        { value: '3/4' as const, label: '¾' },
                        { value: '1/2' as const, label: '½' },
                      ]}
                      aria-label="BAB progression"
                    />
                    <span class="field-label">BAB</span>
                  </label>
                  <div class="field">
                    <span class="whitespace-nowrap"><SaveToggles bind:saves={k.goodSaves} /></span>
                    <span class="field-label">Good saves</span>
                  </div>
                  <label class="field w-12" title="Skill ranks per level">
                    <NumInput bind:value={k.skillRanks} aria-label="Skill ranks per level" />
                    <span class="field-label">Ranks</span>
                  </label>
                </div>
              </td>
            </tr>
          {/if}
        {/each}
        <tr class="print-row hidden print:table-row">{#each { length: 7 }, i (i)}<td></td>{/each}</tr>
      </tbody>
    </table>
  </div>

  <div class="flex flex-wrap items-center gap-2 print:hidden">
    {#if editing || !c.classes.length}<button type="button" class="add-btn" onclick={addClass}>+ Class</button>{/if}
    {#if c.classes.length}
      <Select
        bind:value={() => newLevelId, (v) => (newLevelClass = v ?? '')}
        options={classOptions(c.classes)}
        aria-label="Class for new level"
        class="text-sm"
      />
      {#if c.gestalt}
        <span class="text-sm opacity-60">//</span>
        <Select
          bind:value={newGestaltClass}
          options={gestaltOptions(newLevelId)}
          aria-label="Gestalt class for new level"
          class="text-sm"
        />
      {/if}
      <button type="button" class="btn-primary" onclick={addLevel}>+ Level</button>
    {/if}
  </div>

  {#if editing && c.levels.length}
    <Subsection plain name="history" title="Level history" defaultOpen={false} class="print:hidden">
    <div class="overflow-x-auto">
      <table class="dyn-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Class</th>
            {#if c.gestalt}<th title="Second class taken at this level">Gestalt</th>{/if}
            <th class="text-center">HP roll</th>
            <th title="Favored class bonus">FCB</th>
            {#if hasPrestigeCasting}<th title="Casting classes this level advances by one caster level">Spellcasting</th>{/if}
            <th></th>
          </tr>
        </thead>
        <tbody>
          {#each c.levels as l, i (l.id)}
            <tr>
              <td data-label="#" class="align-middle tabular-nums">{i + 1}</td>
              <td data-label="Class" class="w-28 align-middle">
                <Select class="w-full" bind:value={l.classId} onchange={() => onLevelClass(l, i)} options={classOptions(c.classes)} aria-label="Class for level {i + 1}" />
              </td>
              {#if c.gestalt}
                <td data-label="Gestalt" class="w-28 align-middle">
                  <Select class="w-full" bind:value={l.gestaltClassId} onchange={() => onLevelClass(l, i)} options={gestaltOptions(l.classId)} aria-label="Gestalt class for level {i + 1}" />
                </td>
              {/if}
              <td data-label="HP roll" class="w-20 text-center align-middle">
                {#if i === 0 && c.maxHpFirstLevel}
                  <span class="text-xs opacity-60" title="Max HP at 1st level (change in Settings)">max</span>
                {:else}
                  <NumInput bind:value={l.hpRoll} aria-label="HP rolled at level {i + 1}" />
                {/if}
              </td>
              <td data-label="FCB">
                {#if levelClassIds(c, l).some((id) => c.favoredClassIds.includes(id))}
                  <div class="flex flex-wrap gap-1">
                    <Select
                      class="max-w-48"
                      value={fcbValue(l)}
                      onchange={(v) => setFcb(l, v)}
                      options={[
                        { value: 'hp', label: '+1 HP' },
                        { value: 'skill', label: '+1 skill rank' },
                        ...knownOther.map((o) => ({ value: `other:${o.label}`, label: `+${o.amount} ${o.label}` })),
                        { value: 'new', label: 'Other…' },
                      ]}
                      aria-label="Favored class bonus at level {i + 1}"
                    />
                    {#if drafts[l.id]}
                      <input class="w-14 text-center" bind:value={drafts[l.id].amount} placeholder="1/3" aria-label="Amount per level" title="Amount gained this level, e.g. 1/3" />
                      <input
                        class="min-w-24 flex-1"
                        bind:value={drafts[l.id].label}
                        placeholder="e.g. channel damage"
                        aria-label="Alternate favored class bonus"
                        onblur={() => commitDraft(l)}
                        onkeydown={(e) => e.key === 'Enter' && commitDraft(l)}
                      />
                    {/if}
                  </div>
                {:else}
                  <span class="text-xs opacity-50">not favored class</span>
                {/if}
              </td>
              {#if hasPrestigeCasting}
                {@const adv = advanceOptions(l, i)}
                <td data-label="Spellcasting" class="align-middle whitespace-nowrap">
                  {#if adv}
                    {#if adv.eligible.length}
                      <div class="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                        {#each adv.eligible as k (k.id)}
                          <label class="inline-flex items-center gap-1 whitespace-nowrap">
                            <input type="checkbox" checked={l.spellAdvance.includes(k.id)} onchange={() => toggleAdvance(l, k.id)} aria-label="Level {i + 1} advances {k.name} spellcasting" />
                            {k.name}
                          </label>
                        {/each}
                        <span class="opacity-50" title={adv.byTable ? 'Advances by the class table' : l.spellAdvance.length ? 'Extra advancement (Prestigious Spellcaster)' : 'No spellcasting advancement at this level'}>{adv.byTable ? 'table' : l.spellAdvance.length ? 'feat' : '—'}</span>
                      </div>
                    {:else}
                      <span class="text-xs opacity-50">{adv.k.castingAdvance?.which === 'both' ? 'needs an arcane and a divine casting class' : 'no matching casting class'}</span>
                    {/if}
                  {/if}
                </td>
              {/if}
              <td class="align-middle whitespace-nowrap">
                <button type="button" class="icon-btn" title="Level-up checklist" aria-label="Level {i + 1} checklist" onclick={() => showLevelUp(i)}><ListChecks size={15} /></button>
                <button type="button" class="icon-btn text-accent" aria-label="Remove level {i + 1}" onclick={() => c.levels.splice(i, 1)}>✕</button>
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
    </Subsection>
  {/if}

  {#if d.gestaltConflicts.length}
    <p class="text-sm text-accent">Gestalt: {d.gestaltConflicts.join(', ')} {d.gestaltConflicts.length === 1 ? 'is' : 'are'} taken on both sides.</p>
  {/if}

  {#if app.d.fcb.hp || app.d.fcb.skill || app.d.fcb.other.length}
    <Subsection plain name="fcb" title="FCB ({c.favoredClassIds.map(className).join(', ') || '—'})" hint="Favored class bonuses" class="text-sm">
      <ul class="flex flex-wrap gap-x-3">
        {#if app.d.fcb.hp}<li>+{app.d.fcb.hp} HP</li>{/if}
        {#if app.d.fcb.skill}<li>+{app.d.fcb.skill} skill rank{app.d.fcb.skill === 1 ? '' : 's'}</li>{/if}
        {#each app.d.fcb.other as o (o.label)}
          <li title="Total {o.amount}, rounded down to +{o.value}">{o.label} +{o.amount}{o.amount.includes('/') ? ` (+${o.value})` : ''}</li>
        {/each}
      </ul>
    </Subsection>
  {/if}

  {/snippet}
  </EditMode>
</Section>
