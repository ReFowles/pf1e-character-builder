// Things an item brings to the sheet, linked by `origin = { kind: 'item', ref }`:
// - activated effects (boots of speed) are toggled through a linked macro, which reads
//   its effects from the item and only counts while the item is worn and not used up;
// - limited-use powers (bag of tricks 10/week) are linked special abilities, shown
//   only while the item is on you (worn, for slotted items).
// Removing or selling the item takes both with it.
import type { DbUses } from '../db/types';
import { make } from '../model/defaults';
import type { Character, Item, Macro, MacroEffect, SpecialAbility } from '../model/types';
import { itemsOnCharacter, removeItem, wornItems } from './items';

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

/** A macro's effects: a linked one's come from its item's activated effects (suppressed ones left out). */
export function macroEffects(c: Pick<Character, 'items'>, m: Macro): MacroEffect[] {
  if (m.origin?.kind !== 'item') return m.effects;
  const it = linkedItem(c, m);
  return (it?.effects ?? []).filter((e) => e.activated && !e.suppressed).map((e) => ({ id: e.id, key: e.key, value: String(e.value), type: e.type }));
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

/** Special abilities an item grants. */
export const itemAbilities = (c: Pick<Character, 'specialAbilities'>, it: Pick<Item, 'id'>) => c.specialAbilities.filter((a) => a.origin?.kind === 'item' && a.origin.ref === it.id);

/** Whether a special ability is usable: ordinary ones always; an item's while it's on you, and worn if it has a slot. */
export function abilityAvailable(c: Pick<Character, 'items'>, a: Pick<SpecialAbility, 'origin'>): boolean {
  if (a.origin?.kind !== 'item') return true;
  const it = c.items.find((x) => x.id === a.origin!.ref);
  if (!it || !itemsOnCharacter(c.items).includes(it)) return false;
  return !it.slot || it.slot === 'slotless' || it.equipped;
}

/** Give an item a linked special ability (named after it), with its uses when the data has them. */
export function addItemAbility(c: Character, it: Item, uses?: DbUses): SpecialAbility {
  const counters = uses ? [{ ...make.useCounter(), max: Number(uses.max) || 0, maxExpr: /^\d+$/.test(uses.max) ? '' : uses.max, per: uses.per }] : [make.useCounter()];
  c.specialAbilities.push({ ...make.specialAbility(), name: it.name || 'Item power', source: it.name || 'Item', uses: counters, origin: { kind: 'item', ref: it.id } });
  return c.specialAbilities[c.specialAbilities.length - 1];
}

/** Remove an item from the sheet, with the macros and special abilities linked to it (or to items inside it that leave too). */
export function discardItem(c: Character, it: Item): void {
  removeItem(c.items, it);
  const ids = new Set(c.items.map((x) => x.id));
  const kept = (x: { origin?: { kind: string; ref: string } }) => x.origin?.kind !== 'item' || ids.has(x.origin.ref);
  c.macros = c.macros.filter(kept);
  c.specialAbilities = c.specialAbilities.filter(kept);
  // Weapons that fired it lose the link.
  for (const w of c.weapons) if (w.ammoIds.includes(it.id)) w.ammoIds = w.ammoIds.filter((id) => id !== it.id);
}
