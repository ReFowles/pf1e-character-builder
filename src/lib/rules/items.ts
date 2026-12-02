// Where an item is: on the character, worn, or counting toward carried weight.
import type { Item } from '../model/types';
import { gearValue } from './gear';
import { materialWeight } from './materials';

/** Value of one, in gp. Ammunition adds masterwork, enhancement, special abilities and material to its plain price. */
export const unitValue = (it: Pick<Item, 'price' | 'weight' | 'ammo'>): number => (it.ammo ? gearValue({ ...it.ammo, price: it.price, weight: it.weight }, 'ammo') : it.price);

/** Weight of one, in lb (mithral and darkwood ammunition weighs half). */
export const unitWeight = (it: Pick<Item, 'weight' | 'ammo'>): number => (it.ammo ? materialWeight({ weight: it.weight, material: it.ammo.material }) : it.weight);

/** The ammunition items a weapon is linked to, in its order; links to items that are gone are skipped. */
export const ammoFor = (items: Item[], w: { ammoIds: string[] }): Item[] => w.ammoIds.flatMap((id) => items.find((it) => it.id === id && it.ammo) ?? []);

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

// --- Auras --------------------------------------------------------------------

export type AuraStrength = 'faint' | 'moderate' | 'strong' | 'overwhelming';

/** Aura strength of a magic item by caster level (Core Rulebook, detect magic); null without a caster level. */
export function auraStrength(cl: number): AuraStrength | null {
  if (!(cl > 0)) return null;
  if (cl <= 5) return 'faint';
  if (cl <= 11) return 'moderate';
  if (cl <= 20) return 'strong';
  return 'overwhelming';
}

/** "moderate transmutation, CL 8"; '' when the item has no aura filled in. */
export function auraText(aura: { school: string; cl: number }): string {
  const strength = auraStrength(aura.cl);
  const what = [strength, aura.school.trim()].filter(Boolean).join(' ');
  return [what, aura.cl > 0 ? `CL ${aura.cl}` : ''].filter(Boolean).join(', ');
}

/** Magic items on the character grouped by aura school (as detect magic reads them), schools in alphabetical order; unknown schools last. */
export function aurasBySchool(items: Item[]): { school: string; items: Item[] }[] {
  const groups = new Map<string, Item[]>();
  for (const it of itemsOnCharacter(items)) {
    if (!it.magic) continue;
    const school = it.aura.school.trim().toLowerCase();
    groups.set(school, [...(groups.get(school) ?? []), it]);
  }
  return [...groups]
    .sort(([a], [b]) => (a ? (b ? a.localeCompare(b) : -1) : 1))
    .map(([school, items]) => ({ school, items }));
}

/** The schools of magic, for the aura picker. */
export const AURA_SCHOOLS = ['abjuration', 'conjuration', 'divination', 'enchantment', 'evocation', 'illusion', 'necromancy', 'transmutation', 'universal'] as const;
