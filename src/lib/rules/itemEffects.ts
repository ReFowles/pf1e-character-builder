// Bonuses that well-known permanent magic items always give while worn. Only
// items whose bonus is fixed and unconditional are listed; anything else is
// left for the player to add (or note) by hand.
import { ABILITIES, type Ability, type BonusType, type ItemEffect } from '../model/types';
import { keyShort } from './keys';
import { fmt } from '../ui/format';

type Preset = Omit<ItemEffect, 'id'>;

const ABBR: Record<string, Ability> = { str: 'str', dex: 'dex', con: 'con', int: 'int', wis: 'wis', cha: 'cha' };

/** Items named "<name> +N", each giving +N of `type` to `keys`. */
const FIXED: [RegExp, string[], BonusType][] = [
  [/^belt of giant strength\b/i, ['ability.str'], 'enhancement'],
  [/^belt of incredible dexterity\b/i, ['ability.dex'], 'enhancement'],
  [/^belt of mighty constitution\b/i, ['ability.con'], 'enhancement'],
  [/^belt of physical perfection\b/i, ['ability.str', 'ability.dex', 'ability.con'], 'enhancement'],
  [/^headband of vast intelligence\b/i, ['ability.int'], 'enhancement'],
  [/^headband of inspired wisdom\b/i, ['ability.wis'], 'enhancement'],
  [/^headband of alluring charisma\b/i, ['ability.cha'], 'enhancement'],
  [/^headband of mental superiority\b/i, ['ability.int', 'ability.wis', 'ability.cha'], 'enhancement'],
  [/^cloak of resistance\b/i, ['save'], 'resistance'],
  [/^ring of protection\b/i, ['ac'], 'deflection'],
  [/^amulet of natural armor\b/i, ['ac.natural'], 'enhancement'],
  [/^bracers of armor\b/i, ['ac.armor'], 'armor'],
];

/** Belts of physical might and headbands of mental prowess name their two abilities: "(Str & Dex)". */
const PAIRED = /^(belt of physical might|headband of mental prowess)\b/i;

/** Effects for a known permanent item, by name ("Belt of Giant Strength +4"); [] for anything else. */
export function presetEffects(name: string): Preset[] {
  const bonus = Number(/\+(\d+)/.exec(name)?.[1] ?? 0);
  if (!bonus) return [];
  for (const [re, keys, type] of FIXED) if (re.test(name)) return keys.map((key) => ({ key, value: bonus, type }));
  if (PAIRED.test(name)) {
    const pair = /\((\w+)\s*&\s*(\w+)\)/.exec(name);
    const abilities = pair ? [pair[1], pair[2]].map((a) => ABBR[a.toLowerCase()]) : [];
    if (abilities.length === 2 && abilities.every(Boolean)) return abilities.map((a) => ({ key: `ability.${a}`, value: bonus, type: 'enhancement' }));
  }
  return [];
}

/** Short text for an effect: "+4 enhancement STR", "+1 deflection AC". */
export function effectLabel(e: Preset): string {
  const ability = ABILITIES.find((a) => e.key === `ability.${a}`);
  const target = ability ? ability.toUpperCase() : keyShort(e.key);
  return `${fmt(e.value)}${e.type === 'untyped' ? '' : ` ${e.type}`} ${target}`;
}
