// Crafting (PF1 Core Rulebook, "Magic Item Creation" and the Craft skill).
//
// Magic items: materials cost half the market price; the work goes at 1,000 gp of market
// price per 8-hour day; one check (usually Spellcraft) against DC 5 + caster level, +5 for
// each missing prerequisite. Working faster (+5 DC) doubles the pace, and feats, discoveries
// and mythic abilities add to or multiply it. Those steps are applied in the order the
// player puts them in, since "add then double" and "double then add" differ.
//
// Mundane items: materials cost a third of the price; each week, check result × DC is the
// progress in silver pieces.
import { make } from '../model/defaults';
import { uid } from '../model/id';
import type { Character, CraftProject, CraftSpeedStep, Item } from '../model/types';
import { stack, type Bonus, type Total } from './bonuses';
import { round2 } from './math';

/** Market price worked per 8-hour day on a magic item, before any steps. */
export const BASE_SPEED = 1000;

/** The pace after each step, in list order, and at the end. Steps that are off leave it as it was. */
export function craftSpeed(steps: CraftSpeedStep[], base = BASE_SPEED): { total: number; after: Record<string, number> } {
  let total = base;
  const after: Record<string, number> = {};
  for (const s of steps) {
    if (s.enabled) total = s.op === 'add' ? total + s.value : total * s.value;
    after[s.id] = round2(total);
  }
  return { total: round2(Math.max(0, total)), after };
}

/** What the steps that are on add to the check DC (working faster: +5). */
export const stepsDc = (steps: CraftSpeedStep[]) => steps.reduce((n, s) => n + (s.enabled ? s.dc : 0), 0);

/** The crafting check: the skill's own bonuses and the crafting-only ones, stacked together (two luck bonuses don't add up). */
export function craftCheck(skill: Total | undefined, craftBonuses: Bonus[]): Total {
  return stack([...(skill?.parts ?? []), ...craftBonuses]);
}

/** The DC to make it: 5 + caster level for a magic item (plus what working faster adds), the item's own Craft DC otherwise. */
export const craftDc = (p: Pick<CraftProject, 'kind' | 'cl' | 'dc' | 'dcMod'>, steps: CraftSpeedStep[]) => (p.kind === 'magic' ? 5 + p.cl + stepsDc(steps) : p.dc) + p.dcMod;

/** Raw materials in gp: half the price of a magic item, a third of a mundane one. */
export const materialsCost = (p: Pick<CraftProject, 'kind' | 'price'>) => round2(Math.max(0, p.price) / (p.kind === 'magic' ? 2 : 3));

/**
 * Market price (gp) one session adds: a day's pace for a magic item; for a mundane one a
 * week's check result × DC in silver, and nothing on a failed check.
 */
export function sessionProgress(p: Pick<CraftProject, 'kind' | 'cl' | 'dc' | 'dcMod'>, steps: CraftSpeedStep[], checkResult: number): number {
  if (p.kind === 'magic') return craftSpeed(steps).total;
  const dc = craftDc(p, steps);
  return checkResult >= dc ? round2((checkResult * dc) / 10) : 0;
}

/** Sessions still needed at this rate (days for magic items, weeks for mundane); null when nothing is being added. */
export function sessionsLeft(p: Pick<CraftProject, 'price' | 'progress'>, perSession: number): number | null {
  const left = Math.max(0, p.price - p.progress);
  if (!left) return 0;
  return perSession > 0 ? Math.ceil(left / perSession) : null;
}

export const isComplete = (p: Pick<CraftProject, 'price' | 'progress'>) => p.price > 0 && p.progress >= p.price;

/** Log one session's work; progress never passes the price. */
export function logSession(p: CraftProject, amount: number): void {
  p.progress = round2(Math.min(p.price, p.progress + Math.max(0, amount)));
  p.sessions += 1;
}

/** The finished item, ready for Equipment. */
export function craftedItem(p: Pick<CraftProject, 'name' | 'kind' | 'price' | 'cl' | 'template'>): Item {
  // An item picked from the rules data keeps what came with it (weight, slot, aura, effects, charges).
  if (p.template) return { ...p.template, id: uid(), name: p.name || p.template.name, price: p.price, effects: p.template.effects.map((e) => ({ ...e, id: uid() })) };
  return { ...make.item(), name: p.name || 'Crafted item', price: p.price, magic: p.kind === 'magic', aura: { school: '', cl: p.kind === 'magic' ? p.cl : 0 } };
}

export interface CraftPreset {
  label: string;
  op: CraftSpeedStep['op'];
  value: number;
  dc: number;
  /** Matched against the names of feats, traits, class and mythic abilities on the sheet; absent for steps anyone can take. */
  match?: RegExp;
  summary: string;
}

/** Common things that change the pace, in the order most players apply them. */
export const CRAFT_PRESETS: CraftPreset[] = [
  { label: 'Working faster', op: 'mul', value: 2, dc: 5, summary: 'Raise the DC by 5 to work twice as fast.' },
  { label: 'Favored class bonus', op: 'add', value: 200, dc: 0, summary: 'A favored class bonus that adds to a day of crafting: set the gp to 200 × the times taken.' },
  { label: 'Arcane Builder', op: 'mul', value: 1.25, dc: 0, match: /arcane builder/i, summary: 'Arcane discovery: 25% faster for one kind of item.' },
  { label: 'Mythic Crafter', op: 'mul', value: 2, dc: 0, match: /mythic craft/i, summary: 'Mythic feat: craft in half the time.' },
  { label: 'Crafting Mastery', op: 'mul', value: 2, dc: 0, match: /crafting mastery/i, summary: 'Mythic path ability: twice the progress.' },
  { label: 'Cooperative Crafting', op: 'mul', value: 2, dc: 0, match: /cooperative crafting/i, summary: 'A helper with this feat doubles the gp value crafted each day.' },
];

/** Names on the sheet that can change crafting: feats, traits, class abilities, mythic feats and path abilities, special abilities. */
const namesOn = (c: Character) => [...c.feats, ...c.traits, ...c.classAbilities, ...c.mythic.feats, ...c.mythic.pathAbilities, ...c.specialAbilities].map((x) => x.name);

/** The common steps not in the list yet. Ones the sheet shows you have (by name) come switched on; the rest off. */
export function suggestedSteps(c: Character): CraftSpeedStep[] {
  const have = new Set(c.crafting.steps.map((s) => s.label.trim().toLowerCase()));
  const names = namesOn(c);
  return CRAFT_PRESETS.filter((p) => !have.has(p.label.toLowerCase())).map((p) => make.craftStep(p.label, p.op, p.value, p.dc, !!p.match && names.some((n) => p.match!.test(n))));
}
