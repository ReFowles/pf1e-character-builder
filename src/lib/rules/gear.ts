// Masterwork, enhancement and special material effects on weapons, armor, shields
// and ammunition (PF1 core rules). Material rules live in rules/materials.ts.
import type { ArmorPiece, GearSpecial, Weapon } from '../model/types';
import { round2 } from './math';
import { ENHANCEMENT_COST, MWK_COST, acpReduction, isMasterwork, itemValue, plainPriceFor, type GearKind, type MaterialId, type Priced } from './materials';

export { isMasterwork, type GearKind };

interface Enchantable {
  masterwork: boolean;
  enhancement: number;
  /** Price of the plain item in gp. */
  price: number;
  material?: MaterialId;
  specials?: Pick<GearSpecial, 'bonus' | 'price'>[];
  /** Composite bows (see `compositeCost`). */
  strRating?: number | null;
  name?: string;
}

/** What a composite bow's Strength rating adds to its price: 100 gp a point for a longbow, 75 gp for a shortbow. */
export const compositeCost = (g: { strRating?: number | null; name?: string }) => Math.max(0, g.strRating ?? 0) * (/short/i.test(g.name ?? '') ? 75 : 100);

/**
 * A composite bow in the hands of someone with this Strength modifier: the damage it adds (their
 * modifier, capped at the bow's rating; a penalty always applies) and the −2 on attacks when they
 * are too weak for it.
 */
export function compositeBow(strRating: number, strMod: number): { damage: number; attack: number } {
  return { damage: Math.min(strMod, Math.max(0, strRating)), attack: strMod < strRating ? -2 : 0 };
}

/** Read a bow's rating from its name ("Composite longbow (+2)", "composite shortbow +1 Str"); 0 for a plain composite bow, null for anything else. */
export function ratingFromName(name: string): number | null {
  if (!/composite/i.test(name)) return null;
  const m = /\(\s*\+?(\d+)(?:\s*str(?:ength)?)?\s*\)/i.exec(name) ?? /\+(\d+)\s*str/i.exec(name);
  return m ? Number(m[1]) : 0;
}

/** The enhancement a piece is priced as: its own bonus plus its special abilities' (a +1 flaming sword: 2). */
export const priceBonus = (g: Pick<Enchantable, 'enhancement' | 'specials'>) => Math.max(0, g.enhancement) + (g.specials ?? []).reduce((s, x) => s + Math.max(0, x.bonus), 0);

/** What masterwork and enhancement alone add to the plain price (no material). Older migrations rely on this. */
export function enchantCost(g: Pick<Enchantable, 'masterwork' | 'enhancement'>, kind: GearKind): number {
  const enh = Math.max(0, g.enhancement);
  return (g.masterwork || enh > 0 ? MWK_COST[kind] : 0) + enh * enh * ENHANCEMENT_COST[kind];
}

/** A weapon, armor piece or ammo row as pricing sees it. */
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

/** Full value in gp: the plain item's price plus masterwork, enhancement and special material. */
export const gearValue = (g: Enchantable & { weight?: number; handedness?: Weapon['handedness']; kind?: string; category?: string }, kind: GearKind) =>
  round2(itemValue(priced(g, kind), kind) + (kind === 'weapon' ? compositeCost(g) : 0));

/** Armor check penalty (a number ≤ 0): masterwork armor and shields are 1 easier, mithral 3, a darkwood shield 2. */
export const effectiveAcp = (a: { masterwork: boolean; enhancement: number; checkPenalty: number; material?: MaterialId; kind?: 'armor' | 'shield' }) =>
  0 - Math.max(0, Math.abs(a.checkPenalty) - acpReduction(a));

/** The plain price that makes the full value `total` once masterwork, enhancement and material are added (typing a total into the gp field). */
export const plainPrice = (total: number, g: Enchantable & { weight?: number; handedness?: Weapon['handedness']; kind?: string; category?: string }, kind: GearKind) =>
  plainPriceFor(total - (kind === 'weapon' ? compositeCost(g) : 0), priced(g, kind), kind);

/** The stored check penalty that gives the typed (already eased) penalty once masterwork or the material is applied. */
export const storedAcp = (typed: number, g: { masterwork: boolean; enhancement: number; material?: MaterialId; kind?: 'armor' | 'shield' }) => {
  const n = Math.abs(typed) + acpReduction(g);
  return n ? -n : 0;
};
