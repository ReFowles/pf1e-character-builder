// Where an item is: on the character, worn, or counting toward carried weight.
import type { Item } from '../model/types';

/** The item and the containers it sits in, innermost first (stops at a containment cycle). */
function chain(item: Item, byId: Map<string, Item>): Item[] {
  const out: Item[] = [];
  const seen = new Set<string>();
  for (let x: Item | undefined = item; x && !seen.has(x.id); x = x.containerId ? byId.get(x.containerId) : undefined) {
    out.push(x);
    seen.add(x.id);
  }
  return out;
}

/** Items on the character: neither it nor any container it's in is away (a bag of holding's contents count). */
export function itemsOnCharacter(items: Item[]): Item[] {
  const byId = new Map(items.map((i) => [i.id, i]));
  return items.filter((item) => !chain(item, byId).some((x) => x.notCarried));
}

/** Equipped magic items that are on the character (not away, nor inside something away). */
export const wornItems = (items: Item[]): Item[] => itemsOnCharacter(items).filter((i) => i.equipped && i.magic);

/** Items whose weight counts: on the character and not inside a weightless container. */
export function carriedItems(items: Item[]): Item[] {
  const byId = new Map(items.map((i) => [i.id, i]));
  return itemsOnCharacter(items).filter((item) => !chain(item, byId).slice(1).some((x) => x.weightless));
}

/** Remove an item; anything inside it falls out to wherever it was. */
export function removeItem(items: Item[], it: Item): void {
  for (const ch of items.filter((i) => i.containerId === it.id)) ch.containerId = it.containerId;
  const i = items.indexOf(it);
  if (i >= 0) items.splice(i, 1);
}
