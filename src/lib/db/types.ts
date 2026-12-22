import type { UsePeriod } from '../model/types';
import type { SpellLike } from '../rules/spellLikes';

export interface DbSpell {
  name: string;
  school: string;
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
  uses?: DbUses;
}

export interface DbTrait {
  name: string;
  category: string;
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
  category: string;
  slot: string;
  weight: number;
  price: string;
  summary: string;
  description: string;
  source: string;
  weapon?: DbWeapon;
  armor?: DbArmor;
  aura?: { school: string; cl: number };
  uses?: DbUses;
  charges?: number;
}

export interface DbClass {
  id: string;
  name: string;
  kind: 'base' | 'unchained' | 'prestige' | 'npc';
  hd: number;
  bab: 'full' | '3/4' | '1/2';
  goodSaves: ('fort' | 'ref' | 'will')[];
  skillRanks: number;
  classSkills: string[];
  castingAbility?: 'int' | 'wis' | 'cha';
  casting?: { type: string; progression: string; spells: string };
  summary: string;
  source: string;
  maxLevel: number;
  features: DbClassFeature[];
  table?: DbClassTableRow[];
}

export interface DbClassFeature {
  name: string;
  levels: number[];
  labels?: string[];
  summary: string;
  description: string;
  tables?: DbFeatureTable[];
  uses?: DbUses;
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
  spells: string;
}

export interface DbArchetypeFeature extends DbClassFeature {
  replaces: { name: string; levels?: number[] }[];
}

export interface DbArchetype {
  name: string;
  classId: string;
  summary: string;
  source: string;
  features: DbArchetypeFeature[];
}

export interface DbCompanion {
  name: string;
  kind: 'animal' | 'familiar';
  size: string;
  speed: string;
  naturalArmor: number;
  abilities: { str: number; dex: number; con: number; int: number; wis: number; cha: number };
  attacks: { name: string; damage: string; secondary?: boolean }[];
  senses: string;
  special: string[];
  advancement: string;
  source: string;
}

export interface DbEvolution {
  name: string;
  cost: number;
  summary: string;
  description: string;
  source: string;
}

export interface DbRaceTrait {
  name: string;
  group: string;
  text: string;
  spells?: SpellLike[];
}

export interface DbAltRaceTrait {
  name: string;
  text: string;
  replaces: string[];
  source: string;
  spells?: SpellLike[];
}

export interface DbRace {
  name: string;
  core: boolean;
  type: string;
  size: 'tiny' | 'small' | 'medium' | 'large';
  speeds: Record<string, number>;
  abilities: Partial<Record<'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha', number>>;
  flexible: boolean;
  naturalArmor: number;
  darkvision: number;
  bonuses: { key: string; value: number; type: string; trait?: string }[];
  notes?: { key: string; text: string; trait?: string }[];
  languages: string[];
  traits: DbRaceTrait[];
  alternates?: DbAltRaceTrait[];
  summary: string;
  source: string;
}

export interface DbBuff {
  name: string;
  category: 'spell' | 'feat' | 'item' | 'custom';
  effects: { key: string; value: string; type: string }[];
  situational: { key: string; text: string }[];
  extra: string[];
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
