import type { ArmorPiece, GearSpecial, Weapon } from '../model/types';
import { round2 } from './math';
import { ENHANCEMENT_COST, MWK_COST, acpReduction, isMasterwork, itemValue, plainPriceFor, type GearKind, type MaterialId, type Priced } from './materials';

export { isMasterwork, type GearKind };

interface Enchantable {
  masterwork: boolean;
  enhancement: number;
  price: number;
  material?: MaterialId;
  specials?: Pick<GearSpecial, 'bonus' | 'price'>[];
  strRating?: number | null;
  name?: string;
}

export const compositeCost = (g: { strRating?: number | null; name?: string }) => Math.max(0, g.strRating ?? 0) * (/short/i.test(g.name ?? '') ? 75 : 100);

export function compositeBow(strRating: number, strMod: number): { damage: number; attack: number } {
  return { damage: Math.min(strMod, Math.max(0, strRating)), attack: strMod < strRating ? -2 : 0 };
}

export function ratingFromName(name: string): number | null {
  if (!/composite/i.test(name)) return null;
  const m = /\(\s*\+?(\d+)(?:\s*str(?:ength)?)?\s*\)/i.exec(name) ?? /\+(\d+)\s*str/i.exec(name);
  return m ? Number(m[1]) : 0;
}

export const priceBonus = (g: Pick<Enchantable, 'enhancement' | 'specials'>) => Math.max(0, g.enhancement) + (g.specials ?? []).reduce((s, x) => s + Math.max(0, x.bonus), 0);

export function enchantCost(g: Pick<Enchantable, 'masterwork' | 'enhancement'>, kind: GearKind): number {
  const enh = Math.max(0, g.enhancement);
  return (g.masterwork || enh > 0 ? MWK_COST[kind] : 0) + enh * enh * ENHANCEMENT_COST[kind];
}

function priced(g: Enchantable & Partial<Pick<Weapon, 'weight' | 'handedness'>> & { kind?: string; category?: string }, kind: GearKind): Priced {
  return {
    price: g.price,
    masterwork: g.masterwork,
    enhancement: g.enhancement,
    material: g.material,
    weight: g.weight,
    handedness: g.handedness,
    category: g.category,
    specialBonus: (g.specials ?? []).reduce((s, x) => s + Math.max(0, x.bonus), 0),
    specialPrice: (g.specials ?? []).reduce((s, x) => s + Math.max(0, x.price), 0),
    armorKind: kind === 'armor' ? ((g.kind as ArmorPiece['kind']) ?? 'armor') : undefined,
  };
}

export const gearValue = (g: Enchantable & { weight?: number; handedness?: Weapon['handedness']; kind?: string; category?: string }, kind: GearKind) =>
  round2(itemValue(priced(g, kind), kind) + (kind === 'weapon' ? compositeCost(g) : 0));

export const effectiveAcp = (a: { masterwork: boolean; enhancement: number; checkPenalty: number; material?: MaterialId; kind?: 'armor' | 'shield' }) =>
  0 - Math.max(0, Math.abs(a.checkPenalty) - acpReduction(a));

export const plainPrice = (total: number, g: Enchantable & { weight?: number; handedness?: Weapon['handedness']; kind?: string; category?: string }, kind: GearKind) =>
  plainPriceFor(total - (kind === 'weapon' ? compositeCost(g) : 0), priced(g, kind), kind);

export const storedAcp = (typed: number, g: { masterwork: boolean; enhancement: number; material?: MaterialId; kind?: 'armor' | 'shield' }) => {
  const n = Math.abs(typed) + acpReduction(g);
  return n ? -n : 0;
};
