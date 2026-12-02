// Sheet items built from the bundled rules data: gear and magic items, and potions,
// scrolls and wands made from a spell. Used by Equipment's search and by Crafting.
import type { DbItem, DbSpell } from '../db/types';
import { make } from '../model/defaults';
import { uid } from '../model/id';
import { parseGp } from '../model/migrate';
import { MAGIC_SLOTS, type Item, type MagicSlot } from '../model/types';
import { CONSUMABLE_CHARGES, consumableKindOf, consumableName, consumablePrice, type ConsumableKind, type ConsumableSpec } from './consumables';
import { presetEffects } from './itemEffects';

const toSlot = (s: string): MagicSlot | '' => {
  const slot = s === 'wrists' ? 'wrist' : s;
  return (MAGIC_SLOTS as readonly string[]).includes(slot) ? (slot as MagicSlot) : '';
};

/** A picked piece of gear or magic item, with its slot, aura, charges and (for known permanent items) its bonus filled in. */
export function itemFromDb(it: DbItem): Item {
  const slot = it.category === 'magic' ? toSlot(it.slot) || 'slotless' : '';
  const charges = it.charges ?? 0;
  return {
    ...make.item(),
    name: it.name,
    weight: it.weight,
    price: parseGp(it.price),
    isContainer: it.category === 'container',
    magic: it.category === 'magic' || !!it.aura,
    slot,
    equipped: !!slot,
    // Known permanent items (belts, headbands, cloaks of resistance…) come with their bonus.
    effects: presetEffects(it.name).map((e) => ({ id: uid(), ...e })),
    consumable: charges ? 'charges' : consumableKindOf(it),
    charges,
    tradeGood: it.category === 'tradeGoods',
    ammo: it.category === 'ammo' ? make.ammo() : null,
    aura: { school: it.aura?.school ?? '', cl: it.aura?.cl ?? 0 },
  };
}

/** A potion, scroll or wand of a spell at the standard price. */
export function consumableItem(kind: ConsumableKind, sp: DbSpell, spec: ConsumableSpec): Item {
  return {
    ...make.item(),
    name: consumableName(kind, sp.name, spec),
    price: consumablePrice(kind, spec.level, spec.casterLevel),
    magic: true,
    charges: CONSUMABLE_CHARGES[kind],
    consumable: kind === 'wand' ? 'charges' : 'quantity',
    aura: { school: sp.school, cl: spec.casterLevel },
    notes: sp.summary,
  };
}
