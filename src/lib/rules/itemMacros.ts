// Activated item effects (boots of speed, a ring you switch on) live on the item
// and are toggled through a linked macro (`Macro.origin = { kind: 'item', ref }`).
// The macro reads its effects from the item, and only counts while the item is
// worn and not used up, so nothing has to be kept in sync.
import { make } from '../model/defaults';
import type { Character, Item, Macro, MacroEffect } from '../model/types';
import { removeItem, wornItems } from './items';

/** The item a linked macro belongs to (undefined for ordinary macros, or once the item is gone). */
export const linkedItem = (c: Pick<Character, 'items'>, m: Pick<Macro, 'origin'>): Item | undefined =>
  m.origin?.kind === 'item' ? c.items.find((it) => it.id === m.origin!.ref) : undefined;

/** Used up: nothing left of a stack, or no charges on a charged item. */
const usedUp = (it: Item) => (it.consumable === 'quantity' && it.quantity <= 0) || (it.consumable === 'charges' && it.charges <= 0);

/** Whether a macro can apply: ordinary ones always; linked ones while the item is worn (and on you) and not used up. */
export function macroAvailable(c: Pick<Character, 'items'>, m: Pick<Macro, 'origin'>): boolean {
  if (m.origin?.kind !== 'item') return true;
  const it = linkedItem(c, m);
  return !!it && !usedUp(it) && wornItems(c.items).includes(it);
}

/** A macro's effects: a linked one's come from its item's activated effects. */
export function macroEffects(c: Pick<Character, 'items'>, m: Macro): MacroEffect[] {
  if (m.origin?.kind !== 'item') return m.effects;
  const it = linkedItem(c, m);
  return (it?.effects ?? []).filter((e) => e.activated).map((e) => ({ id: e.id, key: e.key, value: String(e.value), type: e.type }));
}

/** Give an item with activated effects its linked macro (once); take it away when none are left. Returns the macro, if any. */
export function syncItemMacro(c: Character, it: Item): Macro | undefined {
  const linked = c.macros.find((m) => m.origin?.kind === 'item' && m.origin.ref === it.id);
  const wanted = it.effects.some((e) => e.activated);
  if (!wanted) {
    if (linked) c.macros = c.macros.filter((m) => m !== linked);
    return undefined;
  }
  if (linked) return linked;
  c.macros.push({ ...make.macro(), name: it.name || 'Item', category: 'item', origin: { kind: 'item', ref: it.id }, notes: 'Switch on while you use it. Its effects are set on the item in Equipment.' });
  return c.macros[c.macros.length - 1];
}

/** Remove an item from the sheet, with any macro linked to it (or to items inside it that leave too). */
export function discardItem(c: Character, it: Item): void {
  removeItem(c.items, it);
  const ids = new Set(c.items.map((x) => x.id));
  c.macros = c.macros.filter((m) => m.origin?.kind !== 'item' || ids.has(m.origin.ref));
}
