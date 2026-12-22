import { make } from '../model/defaults';
import { uid } from '../model/id';
import type { Character, CraftProject, CraftSpeedStep, Item } from '../model/types';
import { stack, type Bonus, type Total } from './bonuses';
import { round2 } from './math';

export const BASE_SPEED = 1000;

export function craftSpeed(steps: CraftSpeedStep[], base = BASE_SPEED): { total: number; after: Record<string, number> } {
  let total = base;
  const after: Record<string, number> = {};
  for (const s of steps) {
    if (s.enabled) total = s.op === 'add' ? total + s.value : total * s.value;
    after[s.id] = round2(total);
  }
  return { total: round2(Math.max(0, total)), after };
}

export const stepsDc = (steps: CraftSpeedStep[]) => steps.reduce((n, s) => n + (s.enabled ? s.dc : 0), 0);

export function craftCheck(skill: Total | undefined, craftBonuses: Bonus[]): Total {
  return stack([...(skill?.parts ?? []), ...craftBonuses]);
}

export const craftDc = (p: Pick<CraftProject, 'kind' | 'cl' | 'dc' | 'dcMod'>, steps: CraftSpeedStep[]) => (p.kind === 'magic' ? 5 + p.cl + stepsDc(steps) : p.dc) + p.dcMod;

export const materialsCost = (p: Pick<CraftProject, 'kind' | 'price'>) => round2(Math.max(0, p.price) / (p.kind === 'magic' ? 2 : 3));

export function sessionProgress(p: Pick<CraftProject, 'kind' | 'cl' | 'dc' | 'dcMod'>, steps: CraftSpeedStep[], checkResult: number): number {
  if (p.kind === 'magic') return craftSpeed(steps).total;
  const dc = craftDc(p, steps);
  return checkResult >= dc ? round2((checkResult * dc) / 10) : 0;
}

export function sessionsLeft(p: Pick<CraftProject, 'price' | 'progress'>, perSession: number): number | null {
  const left = Math.max(0, p.price - p.progress);
  if (!left) return 0;
  return perSession > 0 ? Math.ceil(left / perSession) : null;
}

export const isComplete = (p: Pick<CraftProject, 'price' | 'progress'>) => p.price > 0 && p.progress >= p.price;

export function logSession(p: CraftProject, amount: number): void {
  p.progress = round2(Math.min(p.price, p.progress + Math.max(0, amount)));
  p.sessions += 1;
}

export function craftedItem(p: Pick<CraftProject, 'name' | 'kind' | 'price' | 'cl' | 'template'>): Item {
  if (p.template) return { ...p.template, id: uid(), name: p.name || p.template.name, price: p.price, effects: p.template.effects.map((e) => ({ ...e, id: uid() })) };
  return { ...make.item(), name: p.name || 'Crafted item', price: p.price, magic: p.kind === 'magic', aura: { school: '', cl: p.kind === 'magic' ? p.cl : 0 } };
}

export interface CraftPreset {
  label: string;
  op: CraftSpeedStep['op'];
  value: number;
  dc: number;
  match?: RegExp;
  summary: string;
}

export const CRAFT_PRESETS: CraftPreset[] = [
  { label: 'Working faster', op: 'mul', value: 2, dc: 5, summary: 'Raise the DC by 5 to work twice as fast.' },
  { label: 'Favored class bonus', op: 'add', value: 200, dc: 0, summary: 'A favored class bonus that adds to a day of crafting: set the gp to 200 × the times taken.' },
  { label: 'Arcane Builder', op: 'mul', value: 1.25, dc: 0, match: /arcane builder/i, summary: 'Arcane discovery: 25% faster for one kind of item.' },
  { label: 'Mythic Crafter', op: 'mul', value: 2, dc: 0, match: /mythic craft/i, summary: 'Mythic feat: craft in half the time.' },
  { label: 'Crafting Mastery', op: 'mul', value: 2, dc: 0, match: /crafting mastery/i, summary: 'Mythic path ability: twice the progress.' },
  { label: 'Cooperative Crafting', op: 'mul', value: 2, dc: 0, match: /cooperative crafting/i, summary: 'A helper with this feat doubles the gp value crafted each day.' },
];

const namesOn = (c: Character) => [...c.feats, ...c.traits, ...c.classAbilities, ...c.mythic.feats, ...c.mythic.pathAbilities, ...c.specialAbilities].map((x) => x.name);

export function suggestedSteps(c: Character): CraftSpeedStep[] {
  const have = new Set(c.crafting.steps.map((s) => s.label.trim().toLowerCase()));
  const names = namesOn(c);
  return CRAFT_PRESETS.filter((p) => !have.has(p.label.toLowerCase())).map((p) => make.craftStep(p.label, p.op, p.value, p.dc, !!p.match && names.some((n) => p.match!.test(n))));
}
