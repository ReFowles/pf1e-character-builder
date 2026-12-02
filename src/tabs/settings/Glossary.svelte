<script lang="ts">
  import Subsection from '../../lib/ui/Subsection.svelte';
  import Section from '../../lib/ui/Section.svelte';

  /** Abbreviations that appear as column labels or on stat boxes, grouped by where you meet them. */
  const GROUPS: { title: string; terms: { abbr: string; meaning: string }[] }[] = [
    {
      title: 'Weapons & armor',
      terms: [
        { abbr: 'Enh', meaning: 'Enhancement bonus (+1, +2…). Adds to attack and damage for weapons, to AC for armor and shields. Magic gear is always masterwork.' },
        { abbr: 'Mwk', meaning: 'Masterwork: a weapon gets +1 to attack rolls; armor and shields have a check penalty 1 lower. Adds 300 gp to a weapon or 150 gp to armor.' },
        { abbr: 'NP', meaning: 'Not proficient: −4 to attack rolls with a weapon; with armor or a shield, its check penalty also applies to attack rolls.' },
        { abbr: 'Eq', meaning: 'Equipped: only equipped armor and shields count toward AC, Max Dex and the check penalty.' },
        { abbr: 'ACP', meaning: 'Armor check penalty on Str- and Dex-based skills (shown with * in the skills table).' },
        { abbr: 'ASF', meaning: 'Arcane spell failure chance while wearing the armor.' },
        { abbr: 'Max Dex', meaning: 'Highest Dex bonus that applies to AC while wearing the armor.' },
        { abbr: 'Wt', meaning: 'Weight in pounds.' },
        { abbr: 'gp', meaning: 'Gold pieces. A weapon or armor’s value includes its masterwork and enhancement cost; typing a value sets the plain item price beneath.' },
      ],
    },
    {
      title: 'Combat',
      terms: [
        { abbr: 'BAB', meaning: 'Base attack bonus.' },
        { abbr: 'CMB / CMD', meaning: 'Combat maneuver bonus / defense, used for grapple, trip, disarm and the like.' },
        { abbr: 'AC', meaning: 'Armor class. Touch AC ignores armor, shield and natural armor; flat-footed (FF) loses Dex and dodge bonuses.' },
        { abbr: 'DR / SR', meaning: 'Damage reduction / spell resistance.' },
        { abbr: 'Atk abil / Dmg abil', meaning: 'Ability that adds to the attack roll / damage roll.' },
        { abbr: '× abil', meaning: 'Multiplier on the damage ability modifier: ½ off-hand, 1, 1½ two-handed.' },
      ],
    },
    {
      title: 'Classes & skills',
      terms: [
        { abbr: 'FC / FCB', meaning: 'Favored class / favored class bonus (+1 HP, +1 skill rank, or a class-specific option each level).' },
        { abbr: 'HD', meaning: 'Hit die, or the number of them (your character level).' },
        { abbr: 'CS', meaning: 'Class skill: +3 once you have a rank in it.' },
        { abbr: '*', meaning: 'Skill affected by the armor check penalty.' },
        { abbr: 'T', meaning: 'Trained only: the skill can’t be used without a rank.' },
      ],
    },
    {
      title: 'Spells',
      terms: [
        { abbr: 'CL', meaning: 'Caster level.' },
        { abbr: 'DC', meaning: 'Difficulty class of a spell’s saving throw: 10 + spell level + casting ability modifier.' },
        { abbr: 'Prep', meaning: 'Times a spell is prepared.' },
      ],
    },
  ];
</script>

<Section id="settings-glossary" title="Glossary">
  {#snippet info()}
    <p>What the short labels on the sheet stand for, grouped by topic. Hover a label on the sheet for its breakdown, or look it up here.</p>
  {/snippet}
  <p class="text-sm opacity-70">What the short labels on the sheet stand for.</p>
  <div class="grid gap-x-6 gap-y-3 sm:grid-cols-2">
    {#each GROUPS as g (g.title)}
      <Subsection plain name={g.title} title={g.title}>
        <dl class="grid grid-cols-[5.5rem_1fr] gap-x-2 gap-y-1 text-sm">
          {#each g.terms as t (t.abbr)}
            <dt class="font-semibold">{t.abbr}</dt>
            <dd>{t.meaning}</dd>
          {/each}
        </dl>
      </Subsection>
    {/each}
  </div>
</Section>
