// Character data holds inputs only. Everything displayed as a computed
// number comes from `derive()` in src/lib/rules.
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

/** 'milestone' levels up by GM decision, so no experience is tracked. */
export type XpTrack = 'slow' | 'medium' | 'fast' | 'milestone';
export type BabProgression = 'full' | '3/4' | '1/2';
export const SAVES = ['fort', 'ref', 'will'] as const;
export type Save = (typeof SAVES)[number];
export const SAVE_NAMES: Record<Save, string> = { fort: 'Fortitude', ref: 'Reflex', will: 'Will' };

/** PF1 bonus types. Same-typed bonuses don't stack (highest wins), except the
 * ones listed in STACKING_TYPES in rules/bonuses.ts. */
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
  /** Permanent +1s gained at 4th, 8th, 12th, 16th and 20th level. */
  level: number;
  /** Values for the sheet's extra columns (Character.abilityColumns), by bonus type. */
  extra: Partial<Record<BonusType, number>>;
  /** Temporary adjustments (e.g. ability damage/drain, rage). */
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
  /** Ability used for spellcasting, if any. */
  castingAbility?: Ability;
  /** Prestige classes can't be favored without the Favored Prestige Class feat. */
  prestige: boolean;
  spellType?: 'arcane' | 'divine' | 'psychic';
  /** Prestige levels (1–10) that grant "+1 level of existing spellcasting class". */
  castingAdvance?: { which: 'arcane' | 'divine' | 'psychic' | 'any' | 'both'; levels: number[] };
  /** Archetype names from the class data, shown in the class's progression table. */
  archetypes: string[];
}

export type FcbKind = 'hp' | 'skill' | 'other';

/** One entry per character level, in the order they were taken. */
export interface LevelEntry extends Identified {
  classId: string;
  hpRoll: number;
  /** 'other' FCBs are named bonuses with a fractional amount, e.g. 1/3 channel damage. */
  fcb: { kind: FcbKind; label: string; amount: string };
  /** Ids of casting classes this (prestige) level advances by one caster level. */
  spellAdvance: string[];
  /** Second class taken at this level under the gestalt rule ('' = none); ignored while the rule is off. */
  gestaltClassId: string;
}

/** A manual modifier entered by the user against a stat key. */
export interface ManualBonus extends Identified {
  key: string;
  value: number;
  type: BonusType;
  source: string;
}

/** A bonus that only applies sometimes ("+2 vs fear"): shown with its stat and in its roll tooltip, never added to the total. */
export interface SituationalNote extends Identified {
  /** Bonus key it sits under: `save`, `save.will`, `ac`, `cmd`, `attack.melee`, `skill.perception`… */
  key: string;
  text: string;
  /** Where it comes from (race, feat, item). Macro notes take the macro's name instead. */
  source: string;
}

export interface SkillEntry extends Identified {
  /** Key from the skill catalog, e.g. 'acrobatics', 'craft', 'knowledge'. */
  skill: string;
  /** Subtype label for Craft/Perform/Profession/Knowledge rows. */
  subtype?: string;
  ranks: number;
  /** Overrides the class-skill flag derived from classes when set. */
  classSkill?: boolean;
  favorite: boolean;
  misc: number;
}

export interface OtherSpeed extends Identified {
  /** fly, swim, climb, burrow, or anything else. */
  mode: string;
  value: number;
  /** Fly maneuverability (clumsy…perfect). */
  maneuverability: string;
}

/** A special sense: darkvision 60 ft, low-light vision (no range), scent. */
export interface Sense extends Identified {
  name: string;
  /** Range in feet; 0 for senses that have none. */
  range: number;
}

export interface Speeds {
  base: number;
  /** Override for speed in medium/heavy armor or load; 0 = calculate. */
  armored: number;
  other: OtherSpeed[];
}

export interface Weapon extends Identified {
  name: string;
  attackAbility: Ability;
  damageAbility: Ability | 'none';
  /** Multiplier for damage ability mod: 0.5 off-hand, 1, 1.5 two-handed. */
  damageMultiplier: number;
  kind: 'melee' | 'ranged';
  /** Not proficient: −4 to attack rolls with this weapon. */
  nonProficient: boolean;
  /** Masterwork: +1 enhancement bonus to attack (doesn't stack with a real enhancement). */
  masterwork: boolean;
  enhancement: number;
  attackMisc: number;
  damageMisc: number;
  damage: string;
  /** Threat range: 20 for a natural 20 only; 19 for 19–20, and so on. */
  critRange: number;
  /** Multiplier text, e.g. ×2. */
  crit: string;
  range: string;
  type: string;
  weight: number;
  /** How many are carried (daggers, javelins); weight and value count each. */
  quantity: number;
  /** Left off the sheet outside edit mode (and in print). */
  hidden: boolean;
  /** Stashed: not on the character (at camp, on a mount), so its weight doesn't count. */
  notCarried: boolean;
  /** Special material (rules/materials.ts); '' for ordinary steel or wood. */
  material: MaterialId;
  /** Light, one-handed, two-handed or ranged: alchemical silver is priced by it. '' when unknown. */
  handedness: Handedness;
  /** Hardness and maximum hit points; null uses the default for its type and material (rules/durability.ts). */
  hardness: number | null;
  hp: number | null;
  /** Damage the weapon itself has taken; broken at half its hit points. */
  hpDamage: number;
  /** Price of the plain weapon in gp; masterwork and enhancement costs are added on top (see rules/gear.ts). */
  price: number;
  /**
   * Composite bows: the Strength rating the bow is built for. Its user adds their Strength bonus to damage up to
   * this, and takes −2 on attacks if their modifier is lower. null for every other weapon.
   */
  strRating: number | null;
  /** Ammunition this weapon can fire: ids of items in Equipment (several weapons can share a stack). */
  ammoIds: string[];
  /** Special abilities (flaming, keen); they raise the price as extra enhancement or by a flat amount. */
  specials: GearSpecial[];
  notes: string;
  extraDamage: ExtraDamage[];
  /** An unarmed strike: blank damage takes the dice from class levels and size (rules/unarmed.ts). */
  unarmed: boolean;
  /** Usable in a flurry (unarmed strikes, monk weapons): shows the flurry attack line. */
  flurry: boolean;
}

/** A special ability on a weapon, armor piece or ammunition (rules/specials.ts lists the common ones). */
export interface GearSpecial extends Identified {
  name: string;
  /** Priced as this much extra enhancement (flaming: 1, holy: 2); 0 for flat-priced abilities. */
  bonus: number;
  /** Flat price in gp (glamered: 2,700); 0 for bonus-priced abilities. */
  price: number;
}

/** What makes an item in Equipment ammunition: per piece, like a weapon. The item's price is the plain price of one. */
export interface AmmoInfo {
  masterwork: boolean;
  enhancement: number;
  material: MaterialId;
  specials: GearSpecial[];
}

/** Dice rolled along with a weapon's damage (Flaming 1d6 fire, sneak attack 3d6 precision). Never multiplied on a critical. */
export interface ExtraDamage extends Identified {
  /** Dice with an optional modifier, e.g. 1d6 or 2d6+1. */
  dice: string;
  /** Damage type or source, e.g. fire, precision. */
  type: string;
  /** Rows that are off aren't added (sneak attack only applies when the target is denied Dex or flanked). */
  active: boolean;
}

export interface ArmorPiece extends Identified {
  name: string;
  kind: 'armor' | 'shield';
  equipped: boolean;
  /** Not proficient: the armor check penalty also applies to attack rolls. */
  nonProficient: boolean;
  acBonus: number;
  /** How many are carried; weight and value count each. */
  quantity: number;
  /** Left off the sheet outside edit mode (and in print); still counts when equipped. */
  hidden: boolean;
  /** Stashed: not on the character, so it can't be worn and its weight doesn't count. */
  notCarried: boolean;
  /** Special material (rules/materials.ts): weight, check penalty, max Dex, spell failure and category follow from it. */
  material: MaterialId;
  /** Hardness and maximum hit points; null uses the default for its type and material (rules/durability.ts). */
  hardness: number | null;
  hp: number | null;
  /** Damage the armor itself has taken; broken at half its hit points. */
  hpDamage: number;
  /** Masterwork: armor check penalty 1 lower. Enhanced armor is always masterwork. */
  masterwork: boolean;
  enhancement: number;
  maxDex: number | null;
  checkPenalty: number;
  spellFailure: number;
  /** Light/medium/heavy for armor, or shield type. */
  category: string;
  weight: number;
  price: number;
  /** Special abilities (fortification, glamered); they raise the price as extra enhancement or by a flat amount. */
  specials: GearSpecial[];
  notes: string;
}

/** One chip, e.g. "fire 10" or "poison" for an immunity. */
export interface Resistance extends Identified {
  name: string;
}

export interface Resource extends Identified {
  name: string;
  max: number;
  /** Optional formula for max, e.g. `max(1, @wis.mod)`; overrides `max`. */
  maxExpr: string;
  /** Uses spent; what's left is the max minus this. */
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

/** Where an ability or pool came from, so re-adding is recognised and removing the class (or item) can take it too. */
export interface Origin {
  kind: 'class' | 'feat' | 'race' | 'item';
  /** Class id on the sheet, feat name, race name or item id. */
  ref: string;
}

/** Points an ability spends from a Readiness resource each time it's used (abundant step: 2 ki). */
export interface PoolCost extends Identified {
  /** Id of the Resource (pool) it spends from. */
  resourceId: string;
  amount: number;
}

export interface SpecialAbility extends Identified {
  name: string;
  source: string;
  /** Its own limited uses (3/day, 5 rounds/day). */
  uses: UseCounter[];
  /** Points it spends from shared pools instead of (or as well as) its own uses. */
  costs: PoolCost[];
  notes: string;
  origin?: Origin;
}

export interface MacroEffect extends Identified {
  key: string;
  /** Number or expression, e.g. `-1 - floor(@bab/4)`. */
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
  /** Damage dice added to matching weapons' damage rolls while active (sneak attack). */
  damageDice: MacroDice[];
  /** Set for a macro linked to an item's activated effects: it reads them from the item and only applies while the item is worn. */
  origin?: Origin;
  /** Situational notes shown while the macro is on (bless: +1 morale vs fear). */
  situational: SituationalNote[];
  notes: string;
}

export interface MacroDice extends Identified {
  /** Number of dice: a number or formula, e.g. `ceil(@class.rogue.level / 2)`. */
  count: string;
  sides: number;
  /** Damage type, e.g. precision. */
  type: string;
  /** Flat amount added to these dice (formula, may be blank), e.g. `@macro.sneak-attack.dice`. Never multiplied on a critical. */
  bonus: string;
  /** What rolls these dice: see DICE_TARGETS in rules/keys.ts (`all`, `ranged`, `weapon:<id>`, `skills`, `save.will`…). */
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
  /** Weight of one unit, in lb. */
  weight: number;
  /** Id of the container item this sits in, if any. */
  containerId: string | null;
  isContainer: boolean;
  /** Contents don't count toward carried weight (e.g. bag of holding). */
  weightless: boolean;
  /** Item (and contents) is not on the character (e.g. on a mount, at home). */
  notCarried: boolean;
  /** Value of one unit, in gp. */
  price: number;
  /** Trade goods sell for their full value, not half. */
  tradeGood: boolean;
  /** Worn/wielded; with a slot, it shows in Magic Items. */
  equipped: boolean;
  /** A magic item: shows its slot and effects (and is listed under Magic Items when worn). */
  magic: boolean;
  /** Magic item body slot ('' = not a slotted item). */
  slot: MagicSlot | '';
  /** Magic aura (used while `magic`): school and caster level. Its strength is derived from the caster level. */
  aura: { school: string; cl: number };
  /** Charges left (wands, staves); 0 = not charged. */
  charges: number;
  /** Used up as it's used: by charge (wands) or one from the stack (potions, scrolls, alchemist's fire). Listed under Abilities & Consumables. */
  consumable: '' | 'charges' | 'quantity';
  notes: string;
  /** Bonuses the item gives while equipped and on the character (belt +4 Str, ring +1 deflection). */
  effects: ItemEffect[];
  /** Ammunition (arrows, bolts, bullets): weapons in Offense link to it and spend from its quantity. null for anything else. */
  ammo: AmmoInfo | null;
}

/** A fixed bonus from a worn item; see rules/itemEffects.ts for the ones filled in automatically. */
export interface ItemEffect extends Identified {
  key: string;
  value: number;
  type: BonusType;
  /** Only while switched on (boots of speed): applied through the item's linked macro instead of always. */
  activated?: boolean;
  /** Suppressed: the effect is kept on the item but gives nothing (an overlapping bonus, a dormant power). */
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
  /** Coins here don't add to carried weight (stored, bag of holding, bank). */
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
  /** Prepared in (or known for) the domain slot. */
  domain: boolean;
  /** Times prepared (prepared casters). */
  prepared: number;
  used: number;
  notes: string;
  /** Touch attack rolled with this spell (BAB + Str for melee, + Dex for ranged); 'none' for no attack roll. */
  attack: 'none' | 'melee' | 'ranged';
  attackMisc: number;
  /** Damage dice, e.g. "1d6"; empty for a spell that doesn't roll damage. */
  damage: string;
  /** Roll the dice once per caster level (fireball: 1d6 per level, max 10). */
  damageDicePerLevel: boolean;
  /** Flat damage added per caster level (cure light wounds: +1 per level, max 5). */
  damageBonusPerLevel: number;
  /** Caster levels that count for the per-level damage; 0 = no cap. */
  damageMax: number;
  damageBonus: number;
  damageType: string;
}

export interface Spellcasting extends Identified {
  /** Class this casting block belongs to (optional; free-form label fallback). */
  classId: string | null;
  label: string;
  kind: 'prepared' | 'spontaneous';
  ability: Ability;
  /** Spell table id (rules/spellTables.ts); '' = enter slots manually. */
  table: string;
  /** One extra domain spell slot per castable spell level 1+ (clerics). */
  domainSlot: boolean;
  /** Base caster level for blocks without a class ("Other"); class blocks use class level. */
  casterLevel: number;
  casterLevelMisc: number;
  concentrationMisc: number;
  spellPenMisc: number;
  /** Base slots per spell level 0..9 from the class table (null = cannot cast). */
  slots: (number | null)[];
  slotsMisc: number[];
  known: (number | null)[];
  /** Slots used today per spell level (spontaneous casters). */
  slotsUsed: number[];
  /** Class-specific details: domains, school, bloodline, patron, mystery... */
  details: { id: string; label: string; value: string }[];
  spells: SpellEntry[];
}

export const MYTHIC_PATHS = ['archmage', 'champion', 'guardian', 'hierophant', 'marshal', 'trickster'] as const;
export type MythicPath = (typeof MYTHIC_PATHS)[number];

export interface MythicEntry extends Identified {
  name: string;
  /** Tier gained (feats, path abilities) or spell level (spells). */
  tier: number;
  notes: string;
}

export interface Mythic {
  enabled: boolean;
  tier: number;
  path: MythicPath | '';
  /** Second path from the Dual Path feat. */
  secondPath: MythicPath | '';
  /** Mythic Paragon: tier counts 2 higher for the potency of mythic abilities, feats and spells. */
  paragon: boolean;
  /** Steps the surge die has been raised by feats or abilities. */
  surgeUpgrades: number;
  powerUsed: number;
  /** Ability raised by +2 at tiers 2, 4, 6, 8, 10. */
  abilityIncreases: (Ability | null)[];
  feats: MythicEntry[];
  pathAbilities: MythicEntry[];
  spells: MythicEntry[];
  notes: string;
}

/** One step of the crafting speed sum, applied in list order: add gp per 8 hours, or multiply what there is so far. */
export interface CraftSpeedStep extends Identified {
  label: string;
  op: 'add' | 'mul';
  value: number;
  /** What the step does to the check DC while it is on (crafting faster: +5). */
  dc: number;
  enabled: boolean;
}

/** Something being made. Progress and price are in gp of the finished item's market price. */
export interface CraftProject extends Identified {
  name: string;
  /** Magic items: Spellcraft, DC 5 + caster level, half price in materials, a set amount of gp per 8 hours. Mundane: a Craft check each week, a third of the price in materials. */
  kind: 'magic' | 'mundane';
  /** Market price in gp. */
  price: number;
  /** Caster level (magic items). */
  cl: number;
  /** Craft DC of the item (mundane). */
  dc: number;
  /** Added to the DC: +5 for each missing prerequisite, or a harder variant. */
  dcMod: number;
  /** The skill row used for the check; '' uses the tab's own. */
  skillId: string;
  /** Market price worked so far, in gp. */
  progress: number;
  /** Eight-hour days (magic) or weeks (mundane) logged. */
  sessions: number;
  /** Raw materials were taken out of carried coins. */
  paid: boolean;
  /** Finished and handed to Equipment. */
  done: boolean;
  notes: string;
  /** The item as picked from the rules data (weight, slot, aura, effects), copied into Equipment when it is finished; null for a typed-in project. */
  template: Item | null;
  /** A custom magic item's parts, priced by the builder; null when the price was typed or came from the rules data. */
  build: CraftBuild | null;
}

export const CRAFT_EFFECTS = [
  'ability', 'armor', 'naturalArmor', 'deflection', 'acOther', 'saveResistance', 'saveOther', 'skill', 'weapon', 'bonusSpell', 'spellResistance',
  'spellScroll', 'spellPotion', 'spellWand', 'spellCommand', 'spellContinuous', 'flat',
] as const;
export type CraftEffectKind = (typeof CRAFT_EFFECTS)[number];

/** One thing a custom magic item does, as the pricing table sees it. */
export interface CraftComponent extends Identified {
  kind: CraftEffectKind;
  /** What it is, in the player's words ("+2 Dexterity", "fly"). */
  label: string;
  /** Size of a bonus, the spell resistance granted, or gp for a flat amount. */
  bonus: number;
  /** Spell effects: spell level (0 counts as ½) and caster level. */
  spellLevel: number;
  casterLevel: number;
  /** Continuous effects: the spell's own duration, which scales the price. */
  duration: 'rounds' | 'minutes' | 'tenMinutes' | 'hours' | 'day';
  /** Command-word and use-activated effects: uses per day; 0 for unlimited. */
  perDay: number;
}

export interface CraftBuild {
  components: CraftComponent[];
  /** Takes no body slot: twice the price. */
  slotless: boolean;
  /** Other adjustments in percent (−10 needs a skill to use, −30 a class or alignment). */
  adjust: number;
}

export interface Crafting {
  /** Skill row used for checks unless a project names its own; '' until one is chosen. */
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
  /** Secondary natural attacks take −5 and add ½ Str to damage. */
  primary: boolean;
  /** Use Dex instead of Str to hit (Weapon Finesse). */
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

/** An ability a companion archetype grants from a master level on. */
export interface CompanionArchetypeFeature extends Identified {
  name: string;
  level: number;
  summary: string;
}

/** An archetype on a companion (Mauler familiar, Bodyguard animal companion): copied from the data or typed in. */
export interface CompanionArchetype extends Identified {
  name: string;
  /** Standard abilities it takes away, by name ("Share spells", "Spell resistance"). */
  replaces: string[];
  features: CompanionArchetypeFeature[];
}

/** A familiar, animal companion, eidolon or other creature tied to the character. */
export interface Companion extends Identified {
  name: string;
  kind: CompanionKind;
  /** Shown after the kind in the title: "Mount", "Divine bond", "Plant companion"… */
  label: string;
  species: string;
  /** Small 3:4 JPEG data URL. */
  portrait: string | null;
  /** Class whose level drives the companion's progression. */
  masterClassId: string | null;
  /** Added to the master's class level (Boon Companion +4, ranger −3...). */
  levelMisc: number;
  creatureType: CreatureType;
  /** Good saves for the creature type (editable for outsiders etc.). */
  goodSaves: Save[];
  /** Hit dice override (0 = the progression table, or the master's level for other creatures). */
  hd: number;
  size: Size;
  speed: string;
  abilities: Record<Ability, { base: number; misc: number; temp: number }>;
  /** +1 ability score increases at the table's levels (animal 4/9/14, phantom 5/10/15, drake 5/10/15/20). */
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
  /** Extra typed columns in the ability score editor ("untyped" shows as Misc). */
  abilityColumns: BonusType[];
  classes: ClassDef[];
  /** Usually one; two for a half-elf (Multitalented) or with the Favored Prestige Class feat. */
  favoredClassIds: string[];
  levels: LevelEntry[];
  /** Max HP at first level instead of the roll. */
  maxHpFirstLevel: boolean;
  /** Gestalt rule: each level advances two classes, taking the better of each. */
  gestalt: boolean;
  hp: { damage: number; temp: number; nonlethal: number };
  conditions: string[];
  speeds: Speeds;
  /** Special senses, one box each beside the speeds. */
  senses: Sense[];
  /** Background Skills are in play (an optional rule): 2 more ranks per level for background skills only, and the Artistry and Lore skills. */
  backgroundSkills: boolean;
  /** Hero Points are in play (an optional rule); the count is kept while it's off. */
  heroPointsRule: boolean;
  heroPoints: number;
  skills: SkillEntry[];
  /** Favorite skill ids in display order. */
  favoriteOrder: string[];
  bonuses: ManualBonus[];
  /** Bonuses that only apply sometimes; shown beside their stat, never added. */
  situational: SituationalNote[];
  weapons: Weapon[];
  armor: ArmorPiece[];
  naturalArmor: number;
  resistances: Resistance[];
  spellResistance: number;
  /** Base miss chance from concealment (%); macros can raise it with the `concealment` key. */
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
  /** Show the Spells tab. */
  spellsTab: boolean;
  /** Show the Companions tab. */
  companionTab: boolean;
  /** Show the Crafting tab. */
  craftingTab: boolean;
  /** An NPC sheet: adds the Stat Block tab and the NPC classes, and shows a challenge rating in place of experience. */
  npcMode: boolean;
  /** NPC details: a typed challenge rating ('' works it out from class levels) and creature type ("humanoid (human)"). */
  npc: { cr: string; type: string };
  crafting: Crafting;
  /** Critical hits: multiply the total of a normal roll, or roll the dice multiplied. */
  critMode: 'total' | 'dice';
  /** Optional point-buy rule for the base ability scores (Rules in Settings). */
  pointBuy: { enabled: boolean; budget: number; freeEighteen: boolean; richard: boolean };
  /** Campaign notes: HTML from the Notes tab's editor. */
  notes: { html: string };
  companions: Companion[];
  mythic: Mythic;
  ui: {
    sections: Record<string, SectionUi>;
    /** Section ids per tab in their small-screen order; missing ids follow in default order. */
    mobileOrder: Record<string, string[]>;
    /** Heights (px) of textareas the user resized, keyed `<section>:<field>`. */
    textSizes: Record<string, number>;
  };
}
