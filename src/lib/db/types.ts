// Shapes of the bundled rules data in public/data/*.json (built by
// scripts/import-data). Entries are copied into a character when picked;
// characters never reference the database at runtime.
import type { UsePeriod } from '../model/types';
import type { SpellLike } from '../rules/spellLikes';

export interface DbSpell {
  name: string;
  school: string;
  /** Spell level per class key, e.g. { wizard: 3, sorcerer: 3 }. */
  levels: Record<string, number>;
  components: string;
  castingTime: string;
  range: string;
  target: string;
  duration: string;
  save: string;
  sr: string;
  summary: string;
  description: string;
  source: string;
}

/** Limited uses from the rules data: a max formula (ours; `@class.level` is the owning class's level) and how often it refreshes. */
export interface DbUses {
  max: string;
  per: UsePeriod;
}

export interface DbFeat {
  name: string;
  tags: string[];
  summary: string;
  description: string;
  source: string;
  /** Limited uses (Combat Reflexes 1 + Dex/round); missing in older data. */
  uses?: DbUses;
}

/** A character trait or drawback (pf-content's pf-traits pack). */
export interface DbTrait {
  name: string;
  /** combat, faith, magic, social, race, region, religion, campaign, drawback… */
  category: string;
  /** What it needs or belongs to: a race, a deity, a region. */
  tags: string[];
  summary: string;
  description: string;
  source: string;
}

export interface DbWeapon {
  damage: string;
  crit: string;
  range: string;
  type: string;
  /** light, 1h, 2h, ranged. */
  handedness: string;
  proficiency: string;
}

export interface DbArmor {
  kind: 'armor' | 'shield';
  ac: number;
  maxDex: number | null;
  acp: number;
  asf: number;
  category: string;
}

export interface DbItem {
  name: string;
  /** gear, magic, weapon, ammo, armor, shield, consumable… */
  category: string;
  slot: string;
  weight: number;
  price: string;
  summary: string;
  description: string;
  source: string;
  weapon?: DbWeapon;
  armor?: DbArmor;
  /** Magic aura: school ("transmutation", "conjuration and abjuration") and caster level. Missing in older data. */
  aura?: { school: string; cl: number };
  /** Uses per day or week (bag of tricks 10/week, metamagic rods 3/day): become a linked special ability. */
  uses?: DbUses;
  /** Charges it comes with (staffs, powder horns). */
  charges?: number;
}

export interface DbClass {
  /** Slug of the name: lowercase, non-alphanumerics → '-'. */
  id: string;
  name: string;
  /** `npc`: adept, aristocrat, commoner, expert, warrior (offered on NPC sheets only). */
  kind: 'base' | 'unchained' | 'prestige' | 'npc';
  hd: number;
  /** Foundry high/med/low. */
  bab: 'full' | '3/4' | '1/2';
  goodSaves: ('fort' | 'ref' | 'will')[];
  /** Skill ranks per level (before Int). */
  skillRanks: number;
  /** App skill keys from src/lib/rules/skills.ts, plus "knowledge:arcana" style subtypes. */
  classSkills: string[];
  castingAbility?: 'int' | 'wis' | 'cha';
  /** From Foundry's system.casting when the class casts spells. */
  casting?: { type: string; progression: string; spells: string };
  summary: string;
  source: string;
  /** Highest class level: 20 for base classes, the table's length for prestige classes. */
  maxLevel: number;
  features: DbClassFeature[];
  /** Prestige classes: the class table as printed, one row per level. */
  table?: DbClassTableRow[];
}

export interface DbClassFeature {
  name: string;
  /** Class levels the feature is gained at (the first) and improves or repeats at. */
  levels: number[];
  /** Table text for each of `levels` when it isn't just the name, e.g. "Sneak Attack +2d6". */
  labels?: string[];
  summary: string;
  description: string;
  /** Tables in the feature's text (unarmed damage by size), kept out of `description`. */
  tables?: DbFeatureTable[];
  /** Limited uses (Rage: 4 + Con mod + 2/level rounds per day); missing in older data. */
  uses?: DbUses;
  /** A shared pool other abilities spend from (ki, grit): goes in Resources. */
  pool?: true;
}

export interface DbFeatureTable {
  title: string;
  head: string[];
  rows: string[][];
}

export interface DbClassTableRow {
  bab: string;
  fort: string;
  ref: string;
  will: string;
  special: string[];
  /** e.g. "+1 level of existing arcane spellcasting class"; '' for none. */
  spells: string;
}

export interface DbArchetypeFeature extends DbClassFeature {
  /** Base class features this replaces, by name; `levels` limits it to those levels ("the bonus feat gained at 1st level"). */
  replaces: { name: string; levels?: number[] }[];
}

export interface DbArchetype {
  /** "Two-Handed Fighter". */
  name: string;
  /** DbClass id of the class it modifies; `familiar` or `animal-companion` for companion archetypes, which replace the standard abilities by name. */
  classId: string;
  summary: string;
  source: string;
  features: DbArchetypeFeature[];
}

export interface DbCompanion {
  name: string;
  kind: 'animal' | 'familiar';
  /** tiny/small/medium/large…, lowercase. */
  size: string;
  /** e.g. "40 ft, fly 60 ft (good)". */
  speed: string;
  naturalArmor: number;
  abilities: { str: number; dex: number; con: number; int: number; wis: number; cha: number };
  attacks: { name: string; damage: string; secondary?: boolean }[];
  senses: string;
  /** Special qualities and attacks. */
  special: string[];
  /** Plain text of the 4th/7th-level advancement paragraph(s); '' for familiars. */
  advancement: string;
  source: string;
}

export interface DbEvolution {
  name: string;
  /** Evolution points. */
  cost: number;
  summary: string;
  description: string;
  source: string;
}

export interface DbRaceTrait {
  name: string;
  /** The heading it sits under: "Standard Racial Traits", "Defense Racial Traits"… */
  group: string;
  text: string;
  /** Spell-like abilities the text grants, found at import (each a real spell). */
  spells?: SpellLike[];
}

/** An alternate racial trait: taking it gives up the standard traits it replaces. */
export interface DbAltRaceTrait {
  name: string;
  text: string;
  /** Standard trait names (as in `DbRace.traits`) it replaces; unmatched ones keep the book's wording. */
  replaces: string[];
  source: string;
  spells?: SpellLike[];
}

export interface DbRace {
  name: string;
  /** Core rulebook race or another book's. */
  core: boolean;
  /** Creature type and subtypes, e.g. "humanoid (dwarf)". */
  type: string;
  size: 'tiny' | 'small' | 'medium' | 'large';
  /** Speeds in feet by mode: land, swim, climb, fly, burrow. */
  speeds: Record<string, number>;
  /** Racial ability score modifiers. */
  abilities: Partial<Record<'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha', number>>;
  /** +2 to one ability score of the player's choice (human, half-elf, half-orc). */
  flexible: boolean;
  /** Base natural armor bonus. */
  naturalArmor: number;
  /** Darkvision range in feet; 0 for none. */
  darkvision: number;
  /** Flat bonuses that always apply, as app bonus keys (skill.perception, save). */
  /** `trait` names the standard trait a bonus comes from, when the text says. */
  bonuses: { key: string; value: number; type: string; trait?: string }[];
  /** Bonuses that only apply sometimes ("+4 dodge vs giants"), as app bonus keys; `trait` as for bonuses. Missing in older data. */
  notes?: { key: string; text: string; trait?: string }[];
  /** Starting languages. */
  languages: string[];
  traits: DbRaceTrait[];
  /** Alternate racial traits (from pf-content; missing in older data). */
  alternates?: DbAltRaceTrait[];
  summary: string;
  source: string;
}

/** A buff from the Foundry buffs compendiums, ready to copy in as a macro. */
export interface DbBuff {
  name: string;
  /** Macro category: spell, feat (class features too), item or custom. */
  category: 'spell' | 'feat' | 'item' | 'custom';
  /** Effects as app bonus keys; values are numbers or formulas (`@cl` is the caster level). */
  effects: { key: string; value: string; type: string }[];
  /** Bonuses that only apply sometimes, as situational notes. */
  situational: { key: string; text: string }[];
  /** What the data has that the sheet can't apply (fly speed, formulas it can't read), as text for the macro's notes. */
  extra: string[];
  /** "1 minute/level", "10 minutes"; '' when the data doesn't say. */
  duration: string;
  summary: string;
  source: string;
}

export interface DbData {
  spells: DbSpell[];
  feats: DbFeat[];
  items: DbItem[];
  classes: DbClass[];
  archetypes: DbArchetype[];
  companions: DbCompanion[];
  evolutions: DbEvolution[];
  races: DbRace[];
  buffs: DbBuff[];
  traits: DbTrait[];
}
