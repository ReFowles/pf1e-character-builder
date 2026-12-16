import { ABILITIES, ABILITY_NAMES, SAVES, SAVE_NAMES, type SkillEntry, type Weapon } from '../model/types';
import { KNOWLEDGES, SKILLS, SKILL_BY_KEY, subtypeKey } from './skills';

export interface KeyDef {
  key: string;
  label: string;
}

/** Abilities that have skills keyed to them (Constitution has none). */
const SKILL_ABILITIES = ABILITIES.filter((a) => SKILLS.some((s) => s.ability === a));

/** Every bonus key derive() reads, for pickers and validation. */
export const BONUS_KEYS: KeyDef[] = [
  ...ABILITIES.map((a) => ({ key: `ability.${a}`, label: `${ABILITY_NAMES[a]} score` })),
  { key: 'attack', label: 'All attack rolls' },
  { key: 'attack.melee', label: 'Melee attack rolls' },
  { key: 'attack.ranged', label: 'Ranged attack rolls' },
  { key: 'attack.extra', label: 'Extra attacks at your highest bonus in a full attack (haste; the highest applies)' },
  { key: 'attack.extra.melee', label: 'Extra melee attacks at your highest bonus (the highest applies)' },
  { key: 'attack.extra.ranged', label: 'Extra ranged attacks at your highest bonus (rapid shot; the highest applies)' },
  { key: 'damage', label: 'All weapon damage' },
  { key: 'damage.melee', label: 'Melee weapon damage' },
  { key: 'damage.ranged', label: 'Ranged weapon damage' },
  { key: 'cmb', label: 'Combat maneuver bonus' },
  { key: 'cmd', label: 'Combat maneuver defense' },
  { key: 'ac', label: 'Armor class (type decides touch/flat-footed)' },
  { key: 'ac.armor', label: 'Armor bonus to AC (its own bonuses stack separately, e.g. magic vestment)' },
  { key: 'ac.shield', label: 'Shield bonus to AC (its own bonuses stack separately)' },
  { key: 'ac.natural', label: 'Natural armor (its own bonuses stack separately, e.g. amulet of natural armor, barkskin)' },
  { key: 'concealment', label: 'Concealment miss chance % (highest applies)' },
  { key: 'save', label: 'All saving throws' },
  { key: 'save.fort', label: 'Fortitude save' },
  { key: 'save.ref', label: 'Reflex save' },
  { key: 'save.will', label: 'Will save' },
  { key: 'init', label: 'Initiative' },
  { key: 'speed', label: 'Base speed (ft)' },
  { key: 'hp.max', label: 'Maximum hit points' },
  { key: 'size.steps', label: 'Size category steps (+1 = one size larger)' },
  { key: 'capacity.mult', label: 'Carrying capacity multiplier (highest applies)' },
  { key: 'skills', label: 'All skill checks' },
  ...SKILL_ABILITIES.map((a) => ({ key: `skills.${a}`, label: `All ${ABILITY_NAMES[a]}-based skill checks` })),
  ...SKILLS.map((s) => ({ key: `skill.${s.key}`, label: `${s.name}${s.multi ? ' (all)' : ''}` })),
  ...KNOWLEDGES.map((k) => ({ key: `skill.knowledge.${k}`, label: `Knowledge (${k})` })),
  { key: 'skillRanks', label: 'Skill ranks to spend' },
  { key: 'skillRanks.background', label: 'Background skill ranks to spend (Background Skills rule)' },
  { key: 'craft.check', label: 'Checks to craft items (Crafting tab), on top of the skill' },
  { key: 'cl', label: 'Caster level' },
  { key: 'concentration', label: 'Concentration checks' },
  { key: 'spell.dc', label: 'Spell save DCs' },
  { key: 'spell.pen', label: 'Spell penetration (caster level checks vs SR)' },
];

export const KEY_LABELS: Record<string, string> = Object.fromEntries(
  BONUS_KEYS.map((k) => [k.key, k.label]),
);

/** Short names for narrow pickers (bonus rows); falls back to KEY_LABELS. */
export const KEY_SHORT: Record<string, string> = {
  ...Object.fromEntries(ABILITIES.map((a) => [`ability.${a}`, a.toUpperCase()])),
  attack: 'Attack',
  'attack.melee': 'Melee attack',
  'attack.ranged': 'Ranged attack',
  'attack.extra': 'Extra attacks',
  'attack.extra.melee': 'Extra melee attacks',
  'attack.extra.ranged': 'Extra ranged attacks',
  damage: 'Damage',
  'damage.melee': 'Melee damage',
  'damage.ranged': 'Ranged damage',
  cmb: 'CMB',
  cmd: 'CMD',
  ac: 'AC',
  'ac.armor': 'Armor bonus',
  'ac.shield': 'Shield bonus',
  'ac.natural': 'Natural armor',
  concealment: 'Concealment',
  save: 'All saves',
  'save.fort': 'Fortitude',
  'save.ref': 'Reflex',
  'save.will': 'Will',
  init: 'Initiative',
  speed: 'Speed',
  'hp.max': 'Max HP',
  skills: 'All skills',
  skillRanks: 'Ranks to spend',
  'skillRanks.background': 'Background ranks',
  ...Object.fromEntries(SKILL_ABILITIES.map((a) => [`skills.${a}`, `${a.toUpperCase()} skills`])),
};
export const keyShort = (k: string) => KEY_SHORT[k] ?? KEY_LABELS[k] ?? k;

/** Formula references available to macros and resource formulas. */
export const FORMULA_REFS = [
  '@level',
  '@hd',
  '@bab',
  '@cl',
  ...ABILITIES.flatMap((a) => [`@${a}`, `@${a}.mod`]),
  '@class.<name>.level',
  '@class.<name>.casterLevel',
  '@macro.<name>.dice',
];

/**
 * Skill bonus keys for the character's skill list: all skills, by ability,
 * then each skill and each subtype row (Craft (alchemy), Perform (sing)…).
 */
export function skillKeys(skills: SkillEntry[]): KeyDef[] {
  const out: KeyDef[] = [
    { key: 'skills', label: 'All skills' },
    ...SKILL_ABILITIES.map((a) => ({ key: `skills.${a}`, label: `${ABILITY_NAMES[a]} skills` })),
  ];
  const seen = new Set(out.map((k) => k.key));
  const push = (key: string, label: string) => {
    if (!seen.has(key)) out.push({ key, label }), seen.add(key);
  };
  for (const e of skills) {
    const def = SKILL_BY_KEY[e.skill];
    if (!def) continue;
    push(`skill.${def.key}`, def.multi ? `${def.name} (all)` : def.name);
    const sub = subtypeKey(e.subtype);
    if (def.multi && sub) push(`skill.${def.key}.${sub}`, `${def.name} (${e.subtype!.trim()})`);
  }
  return out;
}

/** What a macro's extra dice can apply to: damage, attack rolls, saves or skill checks. */
export function diceTargets(weapons: Weapon[], skills: SkillEntry[]): { value: string; label: string; group: string }[] {
  return [
    { value: 'all', label: 'All weapons', group: 'Damage' },
    { value: 'melee', label: 'Melee weapons', group: 'Damage' },
    { value: 'ranged', label: 'Ranged weapons', group: 'Damage' },
    ...weapons.map((w) => ({ value: `weapon:${w.id}`, label: w.name || 'Unnamed weapon', group: 'Damage' })),
    { value: 'attack', label: 'All attacks', group: 'Attack rolls' },
    { value: 'attack.melee', label: 'Melee attacks', group: 'Attack rolls' },
    { value: 'attack.ranged', label: 'Ranged attacks', group: 'Attack rolls' },
    { value: 'save', label: 'All saves', group: 'Saving throws' },
    ...SAVES.map((s) => ({ value: `save.${s}`, label: SAVE_NAMES[s], group: 'Saving throws' })),
    ...skillKeys(skills).map((k) => ({ value: k.key, label: k.label, group: 'Skill checks' })),
  ];
}

/** Short label for a dice target (`weapon:<id>` resolves to the weapon's name). */
export function diceTargetLabel(target: string, weapons: Weapon[], skills: SkillEntry[]): string {
  return diceTargets(weapons, skills).find((t) => t.value === target)?.label ?? (target.startsWith('weapon:') ? 'Removed weapon' : target);
}
