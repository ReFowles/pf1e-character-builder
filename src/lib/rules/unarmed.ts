// Unarmed strikes and flurries. Everyone can strike unarmed (1d3 nonlethal for
// a Medium creature); Improved Unarmed Strike makes it lethal, and monks and
// brawlers deal more damage as they level. The weapon row is an ordinary
// Weapon with `unarmed` set: derive() fills in its dice unless some are typed.
import type { Character, ClassDef, Feat, Weapon } from '../model/types';
import { SIZES } from '../model/types';
import { make } from '../model/defaults';
import { scaleDice } from './dice';
import { babFor, iteratives } from './tables';

/** Classes (by preset id) whose unarmed strike damage grows with level, all on the monk's table. */
export const UNARMED_CLASSES: Record<string, string> = {
  monk: 'Monk',
  'unchained-monk': 'Monk (Unchained)',
  brawler: 'Brawler',
};

/** Weapons usable in a monk's flurry (Core Rulebook monk weapons, plus the temple sword and monk's spade). */
const MONK_WEAPONS = ['kama', 'nunchaku', 'quarterstaff', 'sai', 'shuriken', 'siangham', 'temple sword', "monk's spade", 'unarmed strike'];
export const isMonkWeapon = (name: string) => MONK_WEAPONS.includes(name.trim().toLowerCase().replace(/’/g, "'"));

const IUS = 'improved unarmed strike';
const isIus = (name: string) => name.replace(/\s*\(.*\)\s*$/, '').trim().toLowerCase() === IUS;
export const grantsUnarmed = (feat: string) => isIus(feat);

/** Medium unarmed damage at a monk or brawler level (1d6 at 1st up to 2d10 at 20th). */
export function classUnarmedDice(level: number): string {
  const steps: [number, string][] = [[20, '2d10'], [16, '2d8'], [12, '2d6'], [8, '1d10'], [4, '1d8'], [1, '1d6']];
  return steps.find(([l]) => level >= l)?.[1] ?? '1d3';
}

export interface UnarmedDerived {
  /** Dice for the character's own size, before temporary size changes. */
  dice: string;
  lethal: boolean;
  /** What sets the dice: "Monk 5", or "Untrained" for 1d3. */
  source: string;
}

type ClassRules = Pick<Character, 'classes' | 'feats'> & { info: Pick<Character['info'], 'size'> };

/** The best unarmed progression among the character's classes (they don't stack), scaled to its size. */
export function unarmedStrike(c: ClassRules, classLevels: Record<string, number>): UnarmedDerived {
  let best: { level: number; name: string } | null = null;
  for (const k of c.classes) {
    const n = classLevels[k.id] ?? 0;
    if (k.presetId && UNARMED_CLASSES[k.presetId] && n > 0 && (!best || n > best.level)) best = { level: n, name: UNARMED_CLASSES[k.presetId] };
  }
  const ius = c.feats.some((f) => isIus(f.name));
  const steps = SIZES.indexOf(c.info.size) - SIZES.indexOf('medium');
  return {
    dice: scaleDice(best ? classUnarmedDice(best.level) : '1d3', steps),
    lethal: !!best || ius,
    source: best ? `${best.name} ${best.level}` : ius ? 'Improved Unarmed Strike' : 'Untrained',
  };
}

export interface Flurry {
  /** "Flurry of Blows" or "Brawler's Flurry". */
  name: string;
  /** Class and level it comes from, e.g. "Monk 8". */
  source: string;
  /** Attack bonuses in BAB terms (penalty included); add a weapon's other modifiers to each. */
  attacks: number[];
  /** Penalty on every attack (−2 for the two-weapon style flurries). */
  penalty: number;
}

const desc = (xs: number[]) => [...xs].sort((a, b) => b - a);

/**
 * Flurries the character can make:
 * - Monk: as Two-Weapon Fighting (−2 on all), monk level counts as BAB; Improved at 8th, Greater at 15th.
 * - Unchained monk: one extra attack at the highest bonus, a second at 11th; no penalty.
 * - Brawler (2nd level): as Two-Weapon Fighting (−2 on all); Improved at 8th, Greater at 15th.
 */
export function flurries(c: Pick<Character, 'classes' | 'gestalt'>, classLevels: Record<string, number>, bab: number): Flurry[] {
  const out: Flurry[] = [];
  const twf = (base: number, level: number) => [base, base - 5, base - 10].slice(0, 1 + +(level >= 8) + +(level >= 15));
  for (const k of c.classes) {
    const n = classLevels[k.id] ?? 0;
    if (n < 1) continue;
    if (k.presetId === 'monk') {
      // Monk levels count as BAB for the flurry; other classes' BAB still adds. Gestalt can't split
      // the tracks this way, so it uses the larger of the two.
      const fb = Math.max(bab, c.gestalt ? n : bab - babFor(k.bab, n) + n);
      out.push({ name: 'Flurry of Blows', source: `Monk ${n}`, penalty: -2, attacks: desc([...iteratives(fb), ...twf(fb, n)]).map((x) => x - 2) });
    } else if (k.presetId === 'unchained-monk') {
      out.push({ name: 'Flurry of Blows', source: `Monk (Unchained) ${n}`, penalty: 0, attacks: desc([...iteratives(bab), ...Array(n >= 11 ? 2 : 1).fill(bab)]) });
    } else if (k.presetId === 'brawler' && n >= 2) {
      out.push({ name: "Brawler's Flurry", source: `Brawler ${n}`, penalty: -2, attacks: desc([...iteratives(bab), ...twf(bab, n)]).map((x) => x - 2) });
    }
  }
  return out;
}

/** A fresh unarmed strike row: light, bludgeoning, ×2, dice filled in by derive(). */
export const unarmedWeapon = (): Weapon => ({ ...make.weapon(), name: 'Unarmed strike', unarmed: true, flurry: true, handedness: 'light', type: 'B' });

/** Whether a class or feat on the sheet improves unarmed strikes. */
export const hasUnarmedSource = (c: { classes: Pick<ClassDef, 'presetId'>[]; feats: Pick<Feat, 'name'>[] }) =>
  c.classes.some((k) => !!k.presetId && k.presetId in UNARMED_CLASSES) || c.feats.some((f) => isIus(f.name));

/** Add an unarmed strike row unless there is one; true when added. */
export function ensureUnarmed(c: Pick<Character, 'weapons'>): boolean {
  if (c.weapons.some((w) => w.unarmed)) return false;
  c.weapons.push(unarmedWeapon());
  return true;
}

export function removeUnarmed(c: Pick<Character, 'weapons'>) {
  c.weapons = c.weapons.filter((w) => !w.unarmed);
}
