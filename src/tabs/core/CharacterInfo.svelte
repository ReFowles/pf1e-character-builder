<script lang="ts">
  import { SIZES } from '../../lib/model/types';
  import { app } from '../../lib/state.svelte';
  import Section from '../../lib/ui/Section.svelte';
  import InfoTips from '../../lib/ui/InfoTips.svelte';
  import Field from '../../lib/ui/Field.svelte';
  import Chips from '../../lib/ui/Chips.svelte';
  import Combobox from '../../lib/ui/Combobox.svelte';
  import Select, { opts } from '../../lib/ui/Select.svelte';
  import { raceDialog } from './raceDialogs.svelte';

  const ALIGNMENTS: [string, string][] = [
    ['LG', 'Lawful good'], ['NG', 'Neutral good'], ['CG', 'Chaotic good'],
    ['LN', 'Lawful neutral'], ['N', 'Neutral'], ['CN', 'Chaotic neutral'],
    ['LE', 'Lawful evil'], ['NE', 'Neutral evil'], ['CE', 'Chaotic evil'],
  ];
  const LANGUAGES = [
    'Common', 'Abyssal', 'Aklo', 'Aquan', 'Auran', 'Celestial', 'Draconic', 'Druidic', 'Dwarven',
    'Elven', 'Giant', 'Gnome', 'Goblin', 'Gnoll', 'Halfling', 'Ignan', 'Infernal', 'Orc', 'Sylvan',
    'Terran', 'Undercommon',
  ];
  // Official races to pick from until the race data loads; the field still accepts any text for homebrew.
  const FALLBACK_RACES = [
    'Dwarf', 'Elf', 'Gnome', 'Half-Elf', 'Half-Orc', 'Halfling', 'Human',
    'Aasimar', 'Catfolk', 'Dhampir', 'Drow', 'Fetchling', 'Goblin', 'Hobgoblin', 'Ifrit', 'Kobold',
    'Orc', 'Oread', 'Ratfolk', 'Sylph', 'Tengu', 'Tiefling', 'Undine',
    'Changeling', 'Duergar', 'Gillman', 'Grippli', 'Kitsune', 'Merfolk', 'Nagaji', 'Samsaran',
    'Strix', 'Suli', 'Svirfneblin', 'Vanara', 'Vishkanya', 'Wayang',
  ];
  const raceOptions = $derived(
    raceDialog.races.length
      ? [true, false].flatMap((core) => raceDialog.races.filter((r) => r.core === core).map((r) => ({ value: r.name, group: core ? 'Core races' : 'Other races', title: r.summary })))
      : FALLBACK_RACES.map((value) => ({ value })),
  );
  const ci = $derived(app.char.info);
  // Size-changing effects (Enlarge/Reduce Person) move the effective size; the select sets the base.
  const effective = $derived(app.d.effectiveSize);
  const shifted = $derived(effective !== ci.size);

  /** The hover tooltips of this section, spelled out for the ℹ popover (phones have no hover). */
  const TIPS = [
    ['Race details button (book icon)', 'Racial traits: applies ability modifiers, size and speed, and adds traits to the sheet.'],
    ['Size', 'Closed, the box shows only the effective size letter (accent colour when an effect like Enlarge Person has shifted it); hover shows the effective size and the base size. Open it to set the base size.'],
  ] as const;
</script>

<Section id="info" editable>
  {#snippet info()}
    <p><strong>Size</strong> ({effective}{shifted ? `, base ${ci.size}` : ''}) changes AC and attack rolls, CMB and CMD, Fly and Stealth, and carrying capacity. Active size effects like Enlarge Person change the displayed size; set the base size here.</p>
    <p>Languages can be added, renamed or removed in Edit mode.</p>
    <p><strong>Race</strong>: pick one from the list (or press the book) to see its traits. "Apply to sheet" copies its ability modifiers, size, speed, natural armor, flat racial bonuses, situational notes ("+2 vs poison") and languages; traits can be added to Traits or, for limited-use abilities, Abilities & Consumables.</p>
    <InfoTips tips={TIPS} />
  {/snippet}
  <div class="grid grid-cols-2 gap-x-3 gap-y-1">
    <Field label="Character name"><input class="text-lg font-bold" bind:value={ci.name} /></Field>
    <Field label="Player"><input bind:value={ci.player} /></Field>
  </div>
  <div class="grid grid-cols-[4.25rem_minmax(0,1fr)_3.25rem_minmax(0,1fr)] gap-x-2 gap-y-1">
    <Field label="Align.">
      <Select
        bind:value={ci.alignment}
        aria-label="Alignment"
        options={[{ value: '', label: '—' }, ...ALIGNMENTS.map(([a, name]) => ({ value: a, label: a, title: name }))]}
      />
    </Field>
    <Field label="Race">
      <div class="flex items-center gap-0.5">
        <!-- Picking a race from the list opens its traits, ready to apply. -->
        <Combobox
          class="min-w-0 flex-1"
          bind:value={ci.race}
          options={raceOptions}
          placeholder="Race"
          aria-label="Race"
          onopen={() => raceDialog.load()}
          oncommit={(v, picked) => picked && raceDialog.show(v)}
        />
        <button type="button" class="icon-btn shrink-0 print:hidden" title="Racial traits: apply ability modifiers, size and speed, and add traits to the sheet" aria-label="Race details" onclick={() => raceDialog.show(ci.race)}>
          <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" class="size-4" aria-hidden="true"><path d="M3 4.5c2.5-1 5-1 7 .5 2-1.5 4.5-1.5 7-.5v11c-2.5-1-5-1-7 .5-2-1.5-4.5-1.5-7-.5z M10 5v11" /></svg>
        </button>
      </div>
    </Field>
    <Field label="Size">
      <!-- Closed, the select shows just the effective size letter; the open list sets the base size. -->
      <Select bind:value={ci.size} options={opts(SIZES)} aria-label="Size" title={shifted ? `${effective} (base ${ci.size})` : effective}>
        {#snippet display()}<span class="font-semibold {shifted ? 'text-accent' : ''}">{effective[0].toUpperCase()}</span>{/snippet}
      </Select>
    </Field>
    <Field label="Deity"><input bind:value={ci.deity} /></Field>
  </div>
  <div class="flex flex-col">
    <Chips bind:items={ci.languages} suggestions={LANGUAGES} placeholder="Add language…" label="Add language" />
    <span class="field-label">Languages</span>
  </div>
</Section>
