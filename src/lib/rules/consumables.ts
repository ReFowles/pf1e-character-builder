// Potions, scrolls and wands are built from spells at the standard prices
// (Core Rulebook): the item's spell level is the lowest level any class casts
// it at, and its caster level is the minimum for that class.
import type { DbSpell } from '../db/types';
import type { Item } from '../model/types';
import { itemsOnCharacter } from './items';
import { PRESET_SPELL_TABLE, SPELL_TABLE_BY_ID } from './spellTables';

export type ConsumableKind = 'potion' | 'scroll' | 'wand';

export const CONSUMABLE_MAX_LEVEL: Record<ConsumableKind, number> = { potion: 3, scroll: 9, wand: 4 };
const CONSUMABLE_LABEL: Record<ConsumableKind, string> = { potion: 'Potion of', scroll: 'Scroll of', wand: 'Wand of' };

/** Foundry spell-list keys that don't match a preset id. */
const CLASS_ALIAS: Record<string, string> = { summonerUnchained: 'unchained-summoner', arcanist: 'wizard', psychic: 'sorcerer', occultist: 'magus', mesmerist: 'bard', spiritualist: 'bard', medium: 'bard', adept: 'paladin' };

/** First class level with a slot of the given spell level on the class's table (null when unknown). */
function minCasterLevel(classKey: string, spellLevel: number): number | null {
  const tableId = PRESET_SPELL_TABLE[CLASS_ALIAS[classKey] ?? classKey];
  const table = tableId ? SPELL_TABLE_BY_ID[tableId] : undefined;
  if (!table) return null;
  const row = table.perDay.findIndex((r) => r[spellLevel] !== null);
  return row < 0 ? null : row + 1;
}

export interface ConsumableSpec {
  level: number;
  casterLevel: number;
  classKey: string;
}

/** Lowest spell level (and the cheapest caster level for it) a consumable of this spell can use; null when not allowed. */
export function consumableSpec(spell: DbSpell, kind: ConsumableKind): ConsumableSpec | null {
  let best: ConsumableSpec | null = null;
  for (const [classKey, level] of Object.entries(spell.levels)) {
    if (level > CONSUMABLE_MAX_LEVEL[kind]) continue;
    const casterLevel = minCasterLevel(classKey, level) ?? Math.max(1, level * 2 - 1);
    if (!best || level < best.level || (level === best.level && casterLevel < best.casterLevel)) best = { level, casterLevel, classKey };
  }
  return best;
}

/** Market price in gp. Level 0 counts as half a level. */
export function consumablePrice(kind: ConsumableKind, level: number, casterLevel: number): number {
  const per: Record<ConsumableKind, number> = { potion: 50, scroll: 25, wand: 750 };
  return per[kind] * (level === 0 ? 0.5 : level) * casterLevel;
}

export function consumableName(kind: ConsumableKind, spell: string, spec: ConsumableSpec): string {
  const cl = kind === 'potion' && spec.casterLevel === 1 ? '' : ` (CL ${spec.casterLevel})`;
  return `${CONSUMABLE_LABEL[kind]} ${spell}${cl}`;
}

export const CONSUMABLE_CHARGES: Record<ConsumableKind, number> = { potion: 0, scroll: 0, wand: 50 };

// --- Consumables on the sheet -------------------------------------------------
// Consumables live in Equipment; the Abilities & Consumables section lists the
// ones on the character and spends from the item itself (one count to keep right).

/** Mundane gear used up one at a time: alchemical splash weapons and tools, remedies. */
const USED_UP = /^(acid|alchemist's fire|antitoxin|holy water|unholy water|tanglefoot bag|thunderstone|smokestick|sunrod|tindertwig|alchemist's kindness|bladeguard|antiplague|air crystals|alchemical grease|ambrosia|pedzahr|oil of\b|potion of\b|elixir of\b|scroll of\b|salve of\b|dust of\b)\b/i;

/** How a picked or existing item is spent: wands and staves by charge, potions, scrolls and alchemical gear by count. */
export function consumableKindOf(it: { name: string; category?: string; charges?: number }): Item['consumable'] {
  const name = it.name.trim();
  if (/^(wand|staff)\b/i.test(name) || (it.charges ?? 0) > 0) return 'charges';
  if (USED_UP.test(name) || it.category === 'remedy' || it.category === 'herb') return 'quantity';
  return '';
}

/** Alchemical items the data files under weapons (thrown splash weapons) but that are bought and used up as gear. */
export const isAlchemicalGear = (name: string) => USED_UP.test(name.trim());

export interface ConsumableRow {
  item: Item;
  /** Charges or quantity left. */
  left: number;
  kind: 'charges' | 'quantity';
}

/** Consumables on the character (not away, nor in something away), in Equipment order. */
export const consumableRows = (items: Item[]): ConsumableRow[] =>
  itemsOnCharacter(items)
    .filter((it) => it.consumable)
    .map((it) => ({ item: it, kind: it.consumable as ConsumableRow['kind'], left: it.consumable === 'charges' ? it.charges : it.quantity }));

/** Use one: a charge from a wand, or one from the stack. False when there's none left. */
export function useConsumable(it: Item): boolean {
  if (it.consumable === 'charges') {
    if (it.charges <= 0) return false;
    it.charges -= 1;
    return true;
  }
  if (it.consumable === 'quantity') {
    if (it.quantity <= 0) return false;
    it.quantity -= 1;
    return true;
  }
  return false;
}
