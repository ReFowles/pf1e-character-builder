import type { Character, ClassDef, Feat, Weapon } from '../model/types';
import { SIZES } from '../model/types';
import { make } from '../model/defaults';
import { scaleDice } from './dice';
import { babFor, iteratives } from './tables';

export const UNARMED_CLASSES: Record<string, string> = {
  monk: 'Monk',
  'unchained-monk': 'Monk (Unchained)',
  brawler: 'Brawler',
};

const MONK_WEAPONS = ['kama', 'nunchaku', 'quarterstaff', 'sai', 'shuriken', 'siangham', 'temple sword', "monk's spade", 'unarmed strike'];
export const isMonkWeapon = (name: string) => MONK_WEAPONS.includes(name.trim().toLowerCase().replace(/’/g, "'"));

const IUS = 'improved unarmed strike';
const isIus = (name: string) => name.replace(/\s*\(.*\)\s*$/, '').trim().toLowerCase() === IUS;
export const grantsUnarmed = (feat: string) => isIus(feat);

export function classUnarmedDice(level: number): string {
  const steps: [number, string][] = [[24, '4d8'], [20, '2d10'], [16, '2d8'], [12, '2d6'], [8, '1d10'], [4, '1d8'], [1, '1d6']];
  return steps.find(([l]) => level >= l)?.[1] ?? '1d3';
}

type ClassLike = Pick<ClassDef, 'presetId' | 'archetypes' | 'name'>;
const hasArchetype = (k: Pick<ClassDef, 'archetypes'>, name: string) => k.archetypes.some((a) => a.trim().toLowerCase() === name.toLowerCase());

export interface UnarmedProgression {
  level: number;
  stacks: boolean;
  nonlethalLevel?: number;
  label: string;
}

export function unarmedProgression(k: ClassLike, n: number): UnarmedProgression | null {
  if (n < 1 || !k.presetId) return null;
  const at = (level: number, label: string, stacks = false): UnarmedProgression => ({ level, stacks, label });
  const has = (a: string) => hasArchetype(k, a);
  switch (k.presetId) {
    case 'monk':
    case 'unchained-monk': {
      const name = UNARMED_CLASSES[k.presetId];
      if (has('Menhir Guardian')) return null;
      if (has('Sohei')) return at(Math.min(n, 3), `${name} (Sohei)`);
      if (has('Water Dancer')) return at(Math.max(1, n - 4), `${name} (Water Dancer)`);
      if (has('Softstrike Monk')) return { ...at(Math.max(1, n - 4), `${name} (Softstrike)`), nonlethalLevel: n + 4 };
      return at(n, name);
    }
    case 'brawler':
      return has('Exemplar') || has('Strangler') ? null : at(n, 'Brawler');
    case 'warpriest':
      return has('Sacred Fist') ? at(n, 'Warpriest (Sacred Fist)') : null;
    case 'paladin':
      return has('Iroran Paladin') ? at(Math.max(1, Math.floor(n / 2)), 'Paladin (Iroran)') : null;
    case 'magus':
      if (has('Iron-Ring Striker')) return at(n, 'Magus (Iron-Ring Striker)', true);
      return has('Esoteric') ? at(n, 'Magus (Esoteric)') : null;
    case 'samurai':
      return has('Brawling Blademaster') ? at(n, 'Samurai (Brawling Blademaster)', true) : null;
    case 'bloodrager':
      return has('Bloody-Knuckled Rowdy') && n >= 3 ? at(n - 2, 'Bloodrager (Rowdy)') : null;
    default:
      return null;
  }
}

export const classGrantsUnarmed = (k: ClassLike) => !!unarmedProgression(k, 20);

export interface UnarmedDerived {
  dice: string;
  nonlethalDice?: string;
  lethal: boolean;
  source: string;
}

type ClassRules = Pick<Character, 'feats'> & { classes: (ClassLike & { id: string })[]; info: Pick<Character['info'], 'size'> };

export function unarmedStrike(c: ClassRules, classLevels: Record<string, number>): UnarmedDerived {
  const all = c.classes.flatMap((k) => unarmedProgression(k, classLevels[k.id] ?? 0) ?? []);
  const best = all.filter((p) => !p.stacks).sort((a, b) => b.level - a.level)[0];
  const parts = [...(best ? [best] : []), ...all.filter((p) => p.stacks)];
  const level = parts.reduce((s, p) => s + p.level, 0);
  const nonlethal = best?.nonlethalLevel ? level - best.level + best.nonlethalLevel : 0;
  const ius = c.feats.some((f) => isIus(f.name));
  const steps = SIZES.indexOf(c.info.size) - SIZES.indexOf('medium');
  return {
    dice: scaleDice(level ? classUnarmedDice(level) : '1d3', steps),
    ...(nonlethal ? { nonlethalDice: scaleDice(classUnarmedDice(nonlethal), steps) } : {}),
    lethal: level > 0 || ius,
    source: parts.length ? parts.map((p) => `${p.label} ${p.level}`).join(' + ') : ius ? 'Improved Unarmed Strike' : 'Untrained',
  };
}

export interface Flurry {
  name: string;
  source: string;
  attacks: number[];
  penalty: number;
}

const desc = (xs: number[]) => [...xs].sort((a, b) => b - a);

export function flurries(c: Pick<Character, 'gestalt'> & { classes: (ClassLike & Pick<ClassDef, 'id' | 'bab'>)[] }, classLevels: Record<string, number>, bab: number): Flurry[] {
  const out: Flurry[] = [];
  const twf = (base: number, level: number) => [base, base - 5, base - 10].slice(0, 1 + +(level >= 8) + +(level >= 15));
  const twoWeapon = (name: string, source: string, base: number, level: number): Flurry => ({
    name,
    source,
    penalty: -2,
    attacks: desc([...iteratives(base), ...twf(base, level)]).map((x) => x - 2),
  });
  for (const k of c.classes) {
    const n = classLevels[k.id] ?? 0;
    if (n < 1) continue;
    const has = (a: string) => hasArchetype(k, a);
    if (k.presetId === 'monk') {
      if (has('Sensei') || has('Tetori') || has('Water Dancer')) continue;
      const fb = Math.max(bab, c.gestalt ? n : bab - babFor(k.bab, n) + n);
      out.push(twoWeapon('Flurry of Blows', `Monk ${n}`, fb, n));
    } else if (k.presetId === 'unchained-monk') {
      out.push({ name: 'Flurry of Blows', source: `Monk (Unchained) ${n}`, penalty: 0, attacks: desc([...iteratives(bab), ...Array(n >= 11 ? 2 : 1).fill(bab)]) });
    } else if (k.presetId === 'brawler' && n >= 2 && !has('Strangler')) {
      out.push(twoWeapon("Brawler's Flurry", `Brawler ${n}`, bab, n));
    } else if (k.presetId === 'warpriest' && has('Sacred Fist')) {
      out.push(twoWeapon('Flurry of Blows', `Warpriest (Sacred Fist) ${n}`, bab, n));
    } else if (k.presetId === 'kineticist' && has('Elemental Ascetic')) {
      out.push(twoWeapon('Elemental Flurry', `Kineticist (Elemental Ascetic) ${n}`, bab, n));
    }
  }
  return out;
}

export const classGrantsFlurry = (k: ClassLike & Pick<ClassDef, 'bab'>) =>
  flurries({ gestalt: false, classes: [{ ...k, id: 'k' }] }, { k: 20 }, 15).length > 0;

export const unarmedWeapon = (): Weapon => ({ ...make.weapon(), name: 'Unarmed strike', unarmed: true, flurry: true, handedness: 'light', type: 'B' });

export const hasUnarmedSource = (c: { classes: (ClassLike & Pick<ClassDef, 'bab'>)[]; feats: Pick<Feat, 'name'>[] }) =>
  c.classes.some((k) => classGrantsUnarmed(k) || classGrantsFlurry(k)) || c.feats.some((f) => isIus(f.name));

export function ensureUnarmed(c: Pick<Character, 'weapons'>): boolean {
  if (c.weapons.some((w) => w.unarmed)) return false;
  c.weapons.push(unarmedWeapon());
  return true;
}

export function removeUnarmed(c: Pick<Character, 'weapons'>) {
  c.weapons = c.weapons.filter((w) => !w.unarmed);
}
