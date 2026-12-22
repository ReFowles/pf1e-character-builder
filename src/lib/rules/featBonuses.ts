import type { BonusType, ManualBonus } from '../model/types';
import { slug } from '../slug';

export interface FeatBonus {
  key: string;
  value: number;
  type: BonusType;
}

export const FEAT_BONUSES: Record<string, FeatBonus[]> = {
  'Improved Initiative': [{ key: 'init', value: 4, type: 'untyped' }],
  'Iron Will': [{ key: 'save.will', value: 2, type: 'untyped' }],
  'Great Fortitude': [{ key: 'save.fort', value: 2, type: 'untyped' }],
  'Lightning Reflexes': [{ key: 'save.ref', value: 2, type: 'untyped' }],
  Dodge: [{ key: 'ac', value: 1, type: 'dodge' }],
  'Weapon Focus': [{ key: 'attack', value: 1, type: 'untyped' }],
};

export const SCALING_FEATS = ['Toughness'];

export function featKey(name: string): string | undefined {
  const n = name.replace(/\s*\(.*\)\s*$/, '').trim().toLowerCase();
  return [...Object.keys(FEAT_BONUSES), ...SCALING_FEATS].find((k) => k.toLowerCase() === n);
}

export function bonusRowsFor(name: string, uid: () => string): ManualBonus[] {
  const key = featKey(name);
  return key ? (FEAT_BONUSES[key] ?? []).map((b) => ({ id: uid(), ...b, source: key })) : [];
}

export const hasFeat = (feats: { name: string }[], key: string) => feats.some((f) => featKey(f.name) === key);

export const RETIRED_MACRO_FEATS: Record<string, string> = Object.fromEntries(
  [...Object.keys(FEAT_BONUSES), ...SCALING_FEATS].map((name) => [slug(name), name]),
);
