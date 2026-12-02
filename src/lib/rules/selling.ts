// Selling gear (Core Rulebook): items sell for half their value, trade goods for
// full value. A partly used wand is worth its share of 50 charges.
import type { ArmorPiece, Character, Coins, Item, Weapon } from '../model/types';
import { gearValue } from './gear';
import { round2 } from './math';
import { coinsToGp } from './tables';
import { discardItem } from './itemMacros';
import { unitValue } from './items';

const WAND_CHARGES = 50;

/** What `count` of an item sells for, in gp. */
export function sellValue(it: Item, count = it.quantity): number {
  let each = unitValue(it);
  if (it.consumable === 'charges' && /^wand\b/i.test(it.name.trim())) each = (unitValue(it) * Math.min(it.charges, WAND_CHARGES)) / WAND_CHARGES;
  return round2((it.tradeGood ? each : each / 2) * Math.max(0, count));
}

/** Everything inside a container, at any depth. */
export function contentsOf(items: Item[], id: string): Item[] {
  const inside = new Set([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const it of items)
      if (it.containerId && inside.has(it.containerId) && !inside.has(it.id)) {
        inside.add(it.id);
        grew = true;
      }
  }
  inside.delete(id);
  return items.filter((it) => inside.has(it.id));
}

/** Add gp to a purse as gp, sp and cp (no rounding loss down to the copper). */
export function addGp(coins: Coins, gp: number): void {
  const cp = Math.round(gp * 100);
  coins.gp += Math.floor(cp / 100);
  coins.sp += Math.floor((cp % 100) / 10);
  coins.cp += cp % 10;
}

const COIN_CP = { pp: 1000, gp: 100, sp: 10, cp: 1 } as const;

/**
 * Pay gp out of a purse, making change. Gold goes first, then platinum, silver and copper; if that
 * leaves a remainder, the smallest coin that covers it is broken. Returns false (and takes nothing)
 * when the purse is short.
 */
export function payGp(coins: Coins, gp: number): boolean {
  let need = Math.round(gp * 100);
  if (need <= 0) return true;
  if (Math.round(coinsToGp(coins) * 100) < need) return false;
  for (const kind of ['gp', 'pp', 'sp', 'cp'] as const) {
    const n = Math.min(coins[kind], Math.floor(need / COIN_CP[kind]));
    coins[kind] -= n;
    need -= n * COIN_CP[kind];
  }
  if (need > 0) {
    const kind = (['sp', 'gp', 'pp'] as const).find((k) => coins[k] > 0 && COIN_CP[k] > need)!;
    coins[kind] -= 1;
    const change = COIN_CP[kind] - need;
    coins.gp += Math.floor(change / 100);
    coins.sp += Math.floor((change % 100) / 10);
    coins.cp += change % 10;
  }
  return true;
}

export interface SaleOptions {
  /** How many of the item to sell (defaults to all). */
  count?: number;
  /** Sell a container's contents with it; otherwise they fall out and stay. */
  withContents?: boolean;
}

/** What a sale brings in, before making it. */
export function saleTotal(items: Item[], it: Item, opts: SaleOptions = {}): number {
  const count = Math.min(it.quantity, opts.count ?? it.quantity);
  const own = sellValue(it, count);
  // Contents only go along when the whole container does.
  if (!opts.withContents || count < it.quantity) return own;
  return round2(own + contentsOf(items, it.id).reduce((s, x) => s + sellValue(x), 0));
}

/** Sell an item: the gp goes into carried coins, and the item (or some of a stack) leaves. Returns the gp earned. */
export function sellItem(c: Character, it: Item, opts: SaleOptions = {}): number {
  const count = Math.min(it.quantity, Math.max(0, opts.count ?? it.quantity));
  const gp = saleTotal(c.items, it, { ...opts, count });
  if (count <= 0) return 0;
  if (count < it.quantity) it.quantity -= count;
  else {
    if (opts.withContents) for (const x of contentsOf(c.items, it.id)) c.items.splice(c.items.indexOf(x), 1);
    discardItem(c, it);
  }
  addGp(c.currency.carried, gp);
  return gp;
}

// --- Weapons and armor ----------------------------------------------------------

/** What `count` of a weapon or armor piece sells for: half its full value (masterwork and enhancement included). */
export const gearSaleValue = (piece: Weapon | ArmorPiece, kind: 'weapon' | 'armor', count = piece.quantity) =>
  round2((gearValue(piece, kind) / 2) * Math.max(0, Math.min(count, piece.quantity)));

/** Sell weapons or armor: the gp goes into carried coins; the piece (or some of several) leaves. Returns the gp earned. */
export function sellGear(c: Character, piece: Weapon | ArmorPiece, kind: 'weapon' | 'armor', count = piece.quantity): number {
  const n = Math.max(0, Math.min(count, piece.quantity));
  if (!n) return 0;
  const gp = gearSaleValue(piece, kind, n);
  if (n < piece.quantity) piece.quantity -= n;
  else if (kind === 'weapon') c.weapons = c.weapons.filter((w) => w.id !== piece.id);
  else c.armor = c.armor.filter((a) => a.id !== piece.id);
  addGp(c.currency.carried, gp);
  return gp;
}
