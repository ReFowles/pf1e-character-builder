import type { Item } from '../model/types';
import { gearValue } from './gear';
import { materialWeight } from './materials';

export const unitValue = (it: Pick<Item, 'price' | 'weight' | 'ammo'>): number => (it.ammo ? gearValue({ ...it.ammo, price: it.price, weight: it.weight }, 'ammo') : it.price);

export const unitWeight = (it: Pick<Item, 'weight' | 'ammo'>): number => (it.ammo ? materialWeight({ weight: it.weight, material: it.ammo.material }) : it.weight);

export const ammoFor = (items: Item[], w: { ammoIds: string[] }): Item[] => w.ammoIds.flatMap((id) => items.find((it) => it.id === id && it.ammo) ?? []);

function chain(item: Item, byId: Map<string, Item>): Item[] {
  const out: Item[] = [];
  const seen = new Set<string>();
  for (let x: Item | undefined = item; x && !seen.has(x.id); x = x.containerId ? byId.get(x.containerId) : undefined) {
    out.push(x);
    seen.add(x.id);
  }
  return out;
}

export function itemsOnCharacter(items: Item[]): Item[] {
  const byId = new Map(items.map((i) => [i.id, i]));
  return items.filter((item) => !chain(item, byId).some((x) => x.notCarried));
}

export const wornItems = (items: Item[]): Item[] => itemsOnCharacter(items).filter((i) => i.equipped && i.magic);

export function carriedItems(items: Item[]): Item[] {
  const byId = new Map(items.map((i) => [i.id, i]));
  return itemsOnCharacter(items).filter((item) => !chain(item, byId).slice(1).some((x) => x.weightless));
}

export function removeItem(items: Item[], it: Item): void {
  for (const ch of items.filter((i) => i.containerId === it.id)) ch.containerId = it.containerId;
  const i = items.indexOf(it);
  if (i >= 0) items.splice(i, 1);
}

export type AuraStrength = 'faint' | 'moderate' | 'strong' | 'overwhelming';

export function auraStrength(cl: number): AuraStrength | null {
  if (!(cl > 0)) return null;
  if (cl <= 5) return 'faint';
  if (cl <= 11) return 'moderate';
  if (cl <= 20) return 'strong';
  return 'overwhelming';
}

export function auraText(aura: { school: string; cl: number }): string {
  const strength = auraStrength(aura.cl);
  const what = [strength, aura.school.trim()].filter(Boolean).join(' ');
  return [what, aura.cl > 0 ? `CL ${aura.cl}` : ''].filter(Boolean).join(', ');
}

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

export const AURA_SCHOOLS = ['abjuration', 'conjuration', 'divination', 'enchantment', 'evocation', 'illusion', 'necromancy', 'transmutation', 'universal'] as const;
