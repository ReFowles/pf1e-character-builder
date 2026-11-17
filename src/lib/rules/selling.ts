// Selling gear (Core Rulebook): items sell for half their value, trade goods for
// full value. A partly used wand is worth its share of 50 charges.
import type { Character, Coins, Item } from '../model/types';
import { round2 } from './math';
import { removeItem } from './items';

const WAND_CHARGES = 50;

/** What `count` of an item sells for, in gp. */
export function sellValue(it: Item, count = it.quantity): number {
  let each = it.price;
  if (it.consumable === 'charges' && /^wand\b/i.test(it.name.trim())) each = (it.price * Math.min(it.charges, WAND_CHARGES)) / WAND_CHARGES;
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
    removeItem(c.items, it);
  }
  addGp(c.currency.carried, gp);
  return gp;
}
