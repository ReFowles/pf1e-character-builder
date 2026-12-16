import type { Ability } from '../model/types';
import { slug } from '../slug';

export interface SkillDef {
  key: string;
  name: string;
  ability: Ability;
  trainedOnly: boolean;
  /** Armor check penalty applies. */
  acp: boolean;
  /** Can have multiple rows with a subtype (Craft, Knowledge, ...). */
  multi: boolean;
  /** Only exists under the Background Skills rule (Artistry, Lore). */
  backgroundOnly?: true;
}

const s = (
  key: string,
  name: string,
  ability: Ability,
  trainedOnly = false,
  acp = false,
  multi = false,
): SkillDef => ({ key, name, ability, trainedOnly, acp, multi });

export const SKILLS: SkillDef[] = [
  s('acrobatics', 'Acrobatics', 'dex', false, true),
  s('appraise', 'Appraise', 'int'),
  { ...s('artistry', 'Artistry', 'int', false, false, true), backgroundOnly: true },
  s('bluff', 'Bluff', 'cha'),
  s('climb', 'Climb', 'str', false, true),
  s('craft', 'Craft', 'int', false, false, true),
  s('diplomacy', 'Diplomacy', 'cha'),
  s('disableDevice', 'Disable Device', 'dex', true, true),
  s('disguise', 'Disguise', 'cha'),
  s('escapeArtist', 'Escape Artist', 'dex', false, true),
  s('fly', 'Fly', 'dex', false, true),
  s('handleAnimal', 'Handle Animal', 'cha', true),
  s('heal', 'Heal', 'wis'),
  s('intimidate', 'Intimidate', 'cha'),
  s('knowledge', 'Knowledge', 'int', true, false, true),
  s('linguistics', 'Linguistics', 'int', true),
  { ...s('lore', 'Lore', 'int', true, false, true), backgroundOnly: true },
  s('perception', 'Perception', 'wis'),
  s('perform', 'Perform', 'cha', false, false, true),
  s('profession', 'Profession', 'wis', true, false, true),
  s('ride', 'Ride', 'dex', false, true),
  s('senseMotive', 'Sense Motive', 'wis'),
  s('sleightOfHand', 'Sleight of Hand', 'dex', true, true),
  s('spellcraft', 'Spellcraft', 'int', true),
  s('stealth', 'Stealth', 'dex', false, true),
  s('survival', 'Survival', 'wis'),
  s('swim', 'Swim', 'str', false, true),
  s('useMagicDevice', 'Use Magic Device', 'cha', true),
];

export const SKILL_BY_KEY: Record<string, SkillDef> = Object.fromEntries(
  SKILLS.map((d) => [d.key, d]),
);

export const KNOWLEDGES = [
  'arcana',
  'dungeoneering',
  'engineering',
  'geography',
  'history',
  'local',
  'nature',
  'nobility',
  'planes',
  'religion',
];

/** Normalize a subtype into a key fragment: "Arcana" -> "arcana". */
export const subtypeKey = (subtype: string | undefined) => slug(subtype ?? '');

// Background Skills (Pathfinder Unchained): every level gives 2 extra ranks that only these skills can take.
const BACKGROUND_SKILLS = new Set(['appraise', 'artistry', 'craft', 'handleAnimal', 'linguistics', 'lore', 'perform', 'profession', 'sleightOfHand']);
const BACKGROUND_KNOWLEDGES = new Set(['engineering', 'geography', 'history', 'nobility']);
export const BACKGROUND_RANKS_PER_LEVEL = 2;

export const isBackgroundSkill = (skill: string, subtype?: string) =>
  BACKGROUND_SKILLS.has(skill) || (skill === 'knowledge' && BACKGROUND_KNOWLEDGES.has(subtypeKey(subtype)));

/**
 * Class skill lists hold either a skill key ("stealth", "knowledge" for all
 * knowledges) or "skill:subtype" ("knowledge:arcana").
 */
export function isClassSkill(classSkills: Iterable<string>, skill: string, subtype?: string) {
  const set = new Set(classSkills);
  return set.has(skill) || (!!subtype && set.has(`${skill}:${subtypeKey(subtype)}`));
}
