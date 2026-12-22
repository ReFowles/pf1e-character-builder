import type { Handedness, MaterialId } from '../rules/materials';

export const ABILITIES = ['str', 'dex', 'con', 'int', 'wis', 'cha'] as const;
export type Ability = (typeof ABILITIES)[number];
export const ABILITY_NAMES: Record<Ability, string> = {
  str: 'Strength',
  dex: 'Dexterity',
  con: 'Constitution',
  int: 'Intelligence',
  wis: 'Wisdom',
  cha: 'Charisma',
};

export const SIZES = [
  'fine',
  'diminutive',
  'tiny',
  'small',
  'medium',
  'large',
  'huge',
  'gargantuan',
  'colossal',
] as const;
export type Size = (typeof SIZES)[number];

export type XpTrack = 'slow' | 'medium' | 'fast' | 'milestone';
export type BabProgression = 'full' | '3/4' | '1/2';
export const SAVES = ['fort', 'ref', 'will'] as const;
export type Save = (typeof SAVES)[number];
export const SAVE_NAMES: Record<Save, string> = { fort: 'Fortitude', ref: 'Reflex', will: 'Will' };

export const BONUS_TYPES = [
  'untyped',
  'alchemical',
  'armor',
  'circumstance',
  'competence',
  'deflection',
  'dodge',
  'enhancement',
  'inherent',
  'insight',
  'luck',
  'morale',
  'natural',
  'profane',
  'racial',
  'resistance',
  'sacred',
  'shield',
  'size',
  'trait',
] as const;
export type BonusType = (typeof BONUS_TYPES)[number];

export interface Identified {
  id: string;
}

export interface AbilityScore {
  base: number;
  racial: number;
  level: number;
  extra: Partial<Record<BonusType, number>>;
  temp: number;
}

export interface ClassDef extends Identified {
  name: string;
  presetId?: string;
  hd: number;
  bab: BabProgression;
  goodSaves: Save[];
  skillRanks: number;
  classSkills: string[];
  castingAbility?: Ability;
  prestige: boolean;
  spellType?: 'arcane' | 'divine' | 'psychic';
  castingAdvance?: { which: 'arcane' | 'divine' | 'psychic' | 'any' | 'both'; levels: number[] };
  archetypes: string[];
}

export type FcbKind = 'hp' | 'skill' | 'other';

export interface LevelEntry extends Identified {
  classId: string;
  hpRoll: number;
  fcb: { kind: FcbKind; label: string; amount: string };
  spellAdvance: string[];
  gestaltClassId: string;
}

export interface ManualBonus extends Identified {
  key: string;
  value: number;
  type: BonusType;
  source: string;
}

export interface SituationalNote extends Identified {
  key: string;
  text: string;
  source: string;
}

export interface SkillEntry extends Identified {
  skill: string;
  subtype?: string;
  ranks: number;
  classSkill?: boolean;
  favorite: boolean;
  misc: number;
}

export interface OtherSpeed extends Identified {
  mode: string;
  value: number;
  maneuverability: string;
}

export interface Sense extends Identified {
  name: string;
  range: number;
}

export interface Speeds {
  base: number;
  armored: number;
  other: OtherSpeed[];
}

export interface Weapon extends Identified {
  name: string;
  attackAbility: Ability;
  damageAbility: Ability | 'none';
  damageMultiplier: number;
  kind: 'melee' | 'ranged';
  nonProficient: boolean;
  masterwork: boolean;
  enhancement: number;
  attackMisc: number;
  damageMisc: number;
  damage: string;
  critRange: number;
  crit: string;
  range: string;
  type: string;
  weight: number;
  quantity: number;
  hidden: boolean;
  notCarried: boolean;
  material: MaterialId;
  handedness: Handedness;
  hardness: number | null;
  hp: number | null;
  hpDamage: number;
  price: number;
  strRating: number | null;
  ammoIds: string[];
  specials: GearSpecial[];
  notes: string;
  extraDamage: ExtraDamage[];
  unarmed: boolean;
  flurry: boolean;
}

export interface GearSpecial extends Identified {
  name: string;
  bonus: number;
  price: number;
}

export interface AmmoInfo {
  masterwork: boolean;
  enhancement: number;
  material: MaterialId;
  specials: GearSpecial[];
}

export interface ExtraDamage extends Identified {
  dice: string;
  type: string;
  active: boolean;
}

export interface ArmorPiece extends Identified {
  name: string;
  kind: 'armor' | 'shield';
  equipped: boolean;
  nonProficient: boolean;
  acBonus: number;
  quantity: number;
  hidden: boolean;
  notCarried: boolean;
  material: MaterialId;
  hardness: number | null;
  hp: number | null;
  hpDamage: number;
  masterwork: boolean;
  enhancement: number;
  maxDex: number | null;
  checkPenalty: number;
  spellFailure: number;
  category: string;
  weight: number;
  price: number;
  specials: GearSpecial[];
  notes: string;
}

export interface Resistance extends Identified {
  name: string;
}

export interface Resource extends Identified {
  name: string;
  max: number;
  maxExpr: string;
  used: number;
  notes: string;
  origin?: Origin;
}

export type UsePeriod = 'round' | 'minute' | 'hour' | 'day' | 'week' | 'month' | 'year' | 'other';

export interface UseCounter extends Identified {
  max: number;
  maxExpr: string;
  per: UsePeriod;
  used: number;
}

export interface Origin {
  kind: 'class' | 'feat' | 'race' | 'item';
  ref: string;
}

export interface PoolCost extends Identified {
  resourceId: string;
  amount: number;
}

export interface SpecialAbility extends Identified {
  name: string;
  source: string;
  uses: UseCounter[];
  costs: PoolCost[];
  notes: string;
  origin?: Origin;
}

export interface MacroEffect extends Identified {
  key: string;
  value: string;
  type: BonusType;
}

export type MacroCategory = 'feat' | 'spell' | 'item' | 'condition' | 'class' | 'custom';

export interface Macro extends Identified {
  name: string;
  category: MacroCategory;
  libraryId?: string;
  active: boolean;
  effects: MacroEffect[];
  damageDice: MacroDice[];
  origin?: Origin;
  situational: SituationalNote[];
  notes: string;
}

export interface MacroDice extends Identified {
  count: string;
  sides: number;
  type: string;
  bonus: string;
  applies: string;
}

export interface Trait extends Identified {
  name: string;
  kind: 'character' | 'racial' | 'drawback';
  category: string;
  description: string;
}

export interface Feat extends Identified {
  name: string;
  level: number;
  source: string;
  type: string;
  description: string;
}

export interface ClassAbility extends Identified {
  name: string;
  classId: string;
  level: number;
  description: string;
}

export interface Item extends Identified {
  name: string;
  quantity: number;
  weight: number;
  containerId: string | null;
  isContainer: boolean;
  weightless: boolean;
  notCarried: boolean;
  price: number;
  tradeGood: boolean;
  equipped: boolean;
  magic: boolean;
  slot: MagicSlot | '';
  aura: { school: string; cl: number };
  charges: number;
  consumable: '' | 'charges' | 'quantity';
  notes: string;
  effects: ItemEffect[];
  ammo: AmmoInfo | null;
}

export interface ItemEffect extends Identified {
  key: string;
  value: number;
  type: BonusType;
  activated?: boolean;
  suppressed?: boolean;
}

export const MAGIC_SLOTS = [
  'belt',
  'body',
  'chest',
  'eyes',
  'feet',
  'hands',
  'head',
  'headband',
  'neck',
  'ring',
  'shoulders',
  'wrist',
  'slotless',
] as const;
export type MagicSlot = (typeof MAGIC_SLOTS)[number];

export const COIN_KINDS = ['pp', 'gp', 'sp', 'cp'] as const;
export type Coins = Record<(typeof COIN_KINDS)[number], number>;

export interface CoinLocation extends Identified {
  name: string;
  weightless: boolean;
  coins: Coins;
}

export interface SpellEntry extends Identified {
  name: string;
  level: number;
  school: string;
  duration: string;
  range: string;
  save: string;
  sr: string;
  domain: boolean;
  prepared: number;
  used: number;
  notes: string;
  attack: 'none' | 'melee' | 'ranged';
  attackMisc: number;
  damage: string;
  damageDicePerLevel: boolean;
  damageBonusPerLevel: number;
  damageMax: number;
  damageBonus: number;
  damageType: string;
}

export interface Spellcasting extends Identified {
  classId: string | null;
  label: string;
  kind: 'prepared' | 'spontaneous';
  ability: Ability;
  table: string;
  domainSlot: boolean;
  casterLevel: number;
  casterLevelMisc: number;
  concentrationMisc: number;
  spellPenMisc: number;
  slots: (number | null)[];
  slotsMisc: number[];
  known: (number | null)[];
  slotsUsed: number[];
  details: { id: string; label: string; value: string }[];
  spells: SpellEntry[];
}

export const MYTHIC_PATHS = ['archmage', 'champion', 'guardian', 'hierophant', 'marshal', 'trickster'] as const;
export type MythicPath = (typeof MYTHIC_PATHS)[number];

export interface MythicEntry extends Identified {
  name: string;
  tier: number;
  notes: string;
}

export interface Mythic {
  enabled: boolean;
  tier: number;
  path: MythicPath | '';
  secondPath: MythicPath | '';
  paragon: boolean;
  surgeUpgrades: number;
  powerUsed: number;
  abilityIncreases: (Ability | null)[];
  feats: MythicEntry[];
  pathAbilities: MythicEntry[];
  spells: MythicEntry[];
  notes: string;
}

export interface CraftSpeedStep extends Identified {
  label: string;
  op: 'add' | 'mul';
  value: number;
  dc: number;
  enabled: boolean;
}

export interface CraftProject extends Identified {
  name: string;
  kind: 'magic' | 'mundane';
  price: number;
  cl: number;
  dc: number;
  dcMod: number;
  skillId: string;
  progress: number;
  sessions: number;
  paid: boolean;
  done: boolean;
  notes: string;
  template: Item | null;
  build: CraftBuild | null;
}

export const CRAFT_EFFECTS = [
  'ability', 'armor', 'naturalArmor', 'deflection', 'acOther', 'saveResistance', 'saveOther', 'skill', 'weapon', 'bonusSpell', 'spellResistance',
  'spellScroll', 'spellPotion', 'spellWand', 'spellCommand', 'spellContinuous', 'flat',
] as const;
export type CraftEffectKind = (typeof CRAFT_EFFECTS)[number];

export interface CraftComponent extends Identified {
  kind: CraftEffectKind;
  label: string;
  bonus: number;
  spellLevel: number;
  casterLevel: number;
  duration: 'rounds' | 'minutes' | 'tenMinutes' | 'hours' | 'day';
  perDay: number;
}

export interface CraftBuild {
  components: CraftComponent[];
  slotless: boolean;
  adjust: number;
}

export interface Crafting {
  skillId: string;
  steps: CraftSpeedStep[];
  projects: CraftProject[];
}

export interface SectionUi {
  hidden: boolean;
  collapsed: boolean;
  printHidden: boolean;
}

export const COMPANION_KINDS = ['animal', 'familiar', 'eidolon', 'phantom', 'drake', 'other'] as const;
export const EIDOLON_BASE_FORMS = ['biped', 'quadruped', 'serpentine', 'aquatic', 'avian', 'tauric'] as const;
export type EidolonBaseForm = (typeof EIDOLON_BASE_FORMS)[number];

export interface EidolonEvolution extends Identified {
  name: string;
  cost: number;
  notes: string;
}
export type CompanionKind = (typeof COMPANION_KINDS)[number];
export const CREATURE_TYPES = ['animal', 'magicalBeast', 'outsider', 'dragon', 'vermin', 'other'] as const;
export type CreatureType = (typeof CREATURE_TYPES)[number];

export interface CompanionAttack extends Identified {
  name: string;
  primary: boolean;
  finesse: boolean;
  damage: string;
  attackMisc: number;
  damageMisc: number;
  notes: string;
}

export interface CompanionSkill extends Identified {
  name: string;
  ability: Ability;
  ranks: number;
  classSkill: boolean;
  misc: number;
}

export interface CompanionArchetypeFeature extends Identified {
  name: string;
  level: number;
  summary: string;
}

export interface CompanionArchetype extends Identified {
  name: string;
  replaces: string[];
  features: CompanionArchetypeFeature[];
}

export interface Companion extends Identified {
  name: string;
  kind: CompanionKind;
  label: string;
  species: string;
  portrait: string | null;
  masterClassId: string | null;
  levelMisc: number;
  creatureType: CreatureType;
  goodSaves: Save[];
  hd: number;
  size: Size;
  speed: string;
  abilities: Record<Ability, { base: number; misc: number; temp: number }>;
  abilityIncreases: (Ability | null)[];
  eidolon: { unchained: boolean; baseForm: EidolonBaseForm | ''; subtype: string; evolutions: EidolonEvolution[]; poolMisc: number };
  phantom: { focus: string; form: 'ectoplasmic' | 'incorporeal' };
  drake: { subtype: string; powers: string[] };
  naturalArmor: number;
  armorBonus: number;
  acMisc: number;
  saveMisc: Record<Save, number>;
  hpMisc: number;
  hp: { damage: number; temp: number };
  attacks: CompanionAttack[];
  skills: CompanionSkill[];
  feats: string[];
  tricks: string[];
  special: string[];
  archetypes: CompanionArchetype[];
  notes: string;
}

export interface Character {
  schemaVersion: number;
  id: string;
  info: {
    name: string;
    player: string;
    alignment: string;
    race: string;
    size: Size;
    deity: string;
    languages: string[];
    homeland: string;
  };
  bio: {
    age: string;
    gender: string;
    height: string;
    weight: string;
    build: string;
    skin: string;
    hair: string;
    eyes: string;
    likes: string;
    dislikes: string;
    fears: string;
    goals: string;
    backstory: string;
  };
  portrait: string | null;
  xp: { current: number; track: XpTrack };
  abilities: Record<Ability, AbilityScore>;
  abilityColumns: BonusType[];
  classes: ClassDef[];
  favoredClassIds: string[];
  levels: LevelEntry[];
  maxHpFirstLevel: boolean;
  gestalt: boolean;
  hp: { damage: number; temp: number; nonlethal: number };
  conditions: string[];
  speeds: Speeds;
  senses: Sense[];
  backgroundSkills: boolean;
  heroPointsRule: boolean;
  heroPoints: number;
  skills: SkillEntry[];
  favoriteOrder: string[];
  bonuses: ManualBonus[];
  situational: SituationalNote[];
  weapons: Weapon[];
  armor: ArmorPiece[];
  naturalArmor: number;
  resistances: Resistance[];
  spellResistance: number;
  concealment: number;
  damageReduction: string;
  resources: Resource[];
  specialAbilities: SpecialAbility[];
  macros: Macro[];
  traits: Trait[];
  feats: Feat[];
  classAbilities: ClassAbility[];
  items: Item[];
  currency: { carried: Coins; locations: CoinLocation[] };
  spellcasting: Spellcasting[];
  spellsTab: boolean;
  companionTab: boolean;
  craftingTab: boolean;
  npcMode: boolean;
  npc: { cr: string; type: string };
  crafting: Crafting;
  critMode: 'total' | 'dice';
  pointBuy: { enabled: boolean; budget: number; freeEighteen: boolean; richard: boolean };
  notes: { html: string };
  companions: Companion[];
  mythic: Mythic;
  ui: {
    sections: Record<string, SectionUi>;
    mobileOrder: Record<string, string[]>;
    textSizes: Record<string, number>;
  };
}
