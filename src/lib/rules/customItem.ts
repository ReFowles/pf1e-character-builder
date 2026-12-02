// Pricing a custom magic item (Core Rulebook, Table: Estimating Magic Item Gold Piece Values).
// The table gives a starting point, not a rule: the GM has the last word on any custom item.
import type { CraftBuild, CraftComponent, CraftEffectKind } from '../model/types';
import { round2 } from './math';

export interface CraftEffectDef {
  kind: CraftEffectKind;
  label: string;
  group: 'Bonus' | 'Spell effect' | 'Other';
  /** How the base price is worked out, in words. */
  formula: string;
  /** Which fields the builder shows. */
  needs: 'bonus' | 'spell' | 'spellUses' | 'spellContinuous' | 'sr' | 'gp';
}

export const CRAFT_EFFECT_DEFS: CraftEffectDef[] = [
  { kind: 'ability', label: 'Ability score (enhancement)', group: 'Bonus', formula: 'bonus² × 1,000 gp', needs: 'bonus' },
  { kind: 'armor', label: 'Armor bonus (enhancement)', group: 'Bonus', formula: 'bonus² × 1,000 gp', needs: 'bonus' },
  { kind: 'naturalArmor', label: 'Natural armor (enhancement)', group: 'Bonus', formula: 'bonus² × 2,000 gp', needs: 'bonus' },
  { kind: 'deflection', label: 'AC (deflection)', group: 'Bonus', formula: 'bonus² × 2,000 gp', needs: 'bonus' },
  { kind: 'acOther', label: 'AC (luck, insight, sacred…)', group: 'Bonus', formula: 'bonus² × 2,500 gp', needs: 'bonus' },
  { kind: 'saveResistance', label: 'Saves (resistance)', group: 'Bonus', formula: 'bonus² × 1,000 gp', needs: 'bonus' },
  { kind: 'saveOther', label: 'Saves (luck, insight, sacred…)', group: 'Bonus', formula: 'bonus² × 2,000 gp', needs: 'bonus' },
  { kind: 'skill', label: 'Skill (competence)', group: 'Bonus', formula: 'bonus² × 100 gp', needs: 'bonus' },
  { kind: 'weapon', label: 'Weapon (enhancement)', group: 'Bonus', formula: 'bonus² × 2,000 gp', needs: 'bonus' },
  { kind: 'bonusSpell', label: 'Bonus spell', group: 'Bonus', formula: 'spell level² × 1,000 gp', needs: 'bonus' },
  { kind: 'spellResistance', label: 'Spell resistance', group: 'Bonus', formula: '10,000 gp for each point over SR 12', needs: 'sr' },
  { kind: 'spellScroll', label: 'Single use, spell completion (scroll)', group: 'Spell effect', formula: 'spell level × caster level × 25 gp', needs: 'spell' },
  { kind: 'spellPotion', label: 'Single use, use-activated (potion)', group: 'Spell effect', formula: 'spell level × caster level × 50 gp', needs: 'spell' },
  { kind: 'spellWand', label: '50 charges, spell trigger (wand)', group: 'Spell effect', formula: 'spell level × caster level × 750 gp', needs: 'spell' },
  { kind: 'spellCommand', label: 'Command word', group: 'Spell effect', formula: 'spell level × caster level × 1,800 gp', needs: 'spellUses' },
  { kind: 'spellContinuous', label: 'Use-activated or continuous', group: 'Spell effect', formula: 'spell level × caster level × 2,000 gp, scaled by the spell\'s duration', needs: 'spellContinuous' },
  { kind: 'flat', label: 'A set amount', group: 'Other', formula: 'gp as typed (a special ability with a listed price, an extra material component)', needs: 'gp' },
];
export const craftEffectDef = (kind: CraftEffectKind) => CRAFT_EFFECT_DEFS.find((d) => d.kind === kind)!;

const SQUARED: Partial<Record<CraftEffectKind, number>> = { ability: 1000, armor: 1000, naturalArmor: 2000, deflection: 2000, acOther: 2500, saveResistance: 1000, saveOther: 2000, skill: 100, weapon: 2000, bonusSpell: 1000 };
const SPELL: Partial<Record<CraftEffectKind, number>> = { spellScroll: 25, spellPotion: 50, spellWand: 750, spellCommand: 1800, spellContinuous: 2000 };
/** A continuous effect from a short spell costs more: rounds ×4, 1 minute/level ×2, 10 minutes/level ×1.5, a day or more ×½. */
export const DURATION_FACTOR: Record<CraftComponent['duration'], number> = { rounds: 4, minutes: 2, tenMinutes: 1.5, hours: 1, day: 0.5 };
export const DURATION_LABEL: Record<CraftComponent['duration'], string> = { rounds: 'Rounds (×4)', minutes: '1 minute / level (×2)', tenMinutes: '10 minutes / level (×1.5)', hours: 'Hours (×1)', day: '24 hours or more (×½)' };

/** One part's price on its own, before combining it with the item's other parts. */
export function componentPrice(x: CraftComponent): number {
  const b = Math.max(0, x.bonus);
  if (SQUARED[x.kind]) return b * b * SQUARED[x.kind]!;
  if (x.kind === 'spellResistance') return Math.max(0, b - 12) * 10000;
  if (x.kind === 'flat') return b;
  // A 0-level spell counts as level ½.
  let price = (x.spellLevel > 0 ? x.spellLevel : 0.5) * Math.max(1, x.casterLevel) * SPELL[x.kind]!;
  if (x.kind === 'spellContinuous') price *= DURATION_FACTOR[x.duration];
  // Fewer than five uses a day: a fifth of the price for each.
  if ((x.kind === 'spellCommand' || x.kind === 'spellContinuous') && x.perDay > 0 && x.perDay < 5) price *= x.perDay / 5;
  return round2(price);
}

export interface BuildPrice {
  /** Each part: its own price, and what it counts for (the dearest in full, the rest at 1½ on a slotted item). */
  parts: { id: string; base: number; counted: number }[];
  total: number;
  /** The caster level the parts suggest: the highest among spell effects, else 0. */
  casterLevel: number;
}

/**
 * The item's price: on an item that takes a slot, its dearest ability in full and each other
 * at 1½ times; a slotless item costs double; then any other adjustment in percent.
 */
export function buildPrice(build: CraftBuild): BuildPrice {
  const priced = build.components.map((x) => ({ id: x.id, base: componentPrice(x) }));
  const top = priced.reduce((best, p) => (p.base > (best?.base ?? -1) ? p : best), null as (typeof priced)[number] | null);
  const parts = priced.map((p) => ({ ...p, counted: round2(build.slotless || p === top ? p.base : p.base * 1.5) }));
  const sum = parts.reduce((n, p) => n + p.counted, 0) * (build.slotless ? 2 : 1);
  const spells = build.components.filter((x) => SPELL[x.kind]);
  return { parts, total: Math.max(0, Math.round(sum * (1 + build.adjust / 100))), casterLevel: spells.reduce((n, x) => Math.max(n, x.casterLevel), 0) };
}
