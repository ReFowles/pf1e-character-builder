// Masterwork and enhancement effects on weapons, armor and shields (PF1 core rules).
import { round2 } from './math';

interface Enchantable {
  masterwork: boolean;
  enhancement: number;
  /** Price of the plain item in gp. */
  price: number;
}

/** Magic gear is always masterwork, so any enhancement implies it. */
export const isMasterwork = (g: Pick<Enchantable, 'masterwork' | 'enhancement'>) => g.masterwork || g.enhancement > 0;

export type GearKind = 'weapon' | 'armor' | 'ammo';
/** Masterwork surcharge: +300 gp on a weapon, +150 gp on armor or a shield, +6 gp per piece of ammunition. */
const MWK_COST: Record<GearKind, number> = { weapon: 300, armor: 150, ammo: 6 };
/** Enhancement surcharge: bonus² × this (weapons 2,000 gp; armor and shields 1,000 gp; ammunition per piece, the weapon cost for 50). */
const ENHANCEMENT_COST: Record<GearKind, number> = { weapon: 2000, armor: 1000, ammo: 2000 / 50 };

/** What the masterwork quality and enhancement add to the plain item's price. */
export function enchantCost(g: Pick<Enchantable, 'masterwork' | 'enhancement'>, kind: GearKind): number {
  const enh = Math.max(0, g.enhancement);
  return (isMasterwork(g) ? MWK_COST[kind] : 0) + enh * enh * ENHANCEMENT_COST[kind];
}

/** Full value in gp: the plain item's price plus masterwork and enhancement. */
export const gearValue = (g: Enchantable, kind: GearKind) => round2(g.price + enchantCost(g, kind));

/** Armor check penalty (a number ≤ 0): masterwork armor and shields are 1 easier. */
export const effectiveAcp = (a: { masterwork: boolean; enhancement: number; checkPenalty: number }) =>
  0 - Math.max(0, Math.abs(a.checkPenalty) - (isMasterwork(a) ? 1 : 0));

/** The plain price that makes the full value `total` once masterwork and enhancement are added (typing a total into the gp field). */
export const plainPrice = (total: number, g: Pick<Enchantable, 'masterwork' | 'enhancement'>, kind: GearKind) =>
  Math.max(0, round2(total - enchantCost(g, kind)));

/** The stored check penalty that gives the typed (already eased) penalty once masterwork is applied. */
export const storedAcp = (typed: number, g: Pick<Enchantable, 'masterwork' | 'enhancement'>) => {
  const n = Math.abs(typed) + (isMasterwork(g) ? 1 : 0);
  return n ? -n : 0;
};
