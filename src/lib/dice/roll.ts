import type { Total } from '../rules/bonuses';
import { formatNotation, parseNotation, type Notation } from './notation';
import { cryptoRng, type Rng } from './rng';

export interface RollPart {
  source: string;
  value: number;
}

export interface DieResult {
  sides: number;
  value: number;
  sign: 1 | -1;
}

export interface RollSpec {
  title: string;
  subtitle?: string;
  notation: string;
  multiplier?: number;
  parts?: RollPart[];
  extras?: { label: string; notation: string }[];
}

export interface ExtraResult {
  label: string;
  notation: string;
  dice: DieResult[];
  modifier: number;
  total: number;
}

export interface RollResult {
  id: string;
  title: string;
  subtitle?: string;
  notation: string;
  dice: DieResult[];
  modifier: number;
  parts: RollPart[];
  total: number;
  multiplier: number;
  extras?: ExtraResult[];
  at: number;
  mode: 'instant' | '3d';
}

export function rollDice(n: Notation, rng: Rng = cryptoRng): DieResult[] {
  return n.dice.flatMap((t) => Array.from({ length: t.count }, () => ({ sides: t.sides, value: rng(t.sides), sign: t.sign })));
}

const diceCount = (n: Notation) => n.dice.reduce((s, t) => s + t.count, 0);
const diceSum = (dice: DieResult[]) => dice.reduce((s, d) => s + d.sign * d.value, 0);

function parsedExtras(spec: RollSpec) {
  return (spec.extras ?? []).flatMap((e) => {
    const n = parseNotation(e.notation, true);
    return n ? [{ label: e.label, n }] : [];
  });
}

export function throwNotation(spec: RollSpec, n: Notation): Notation {
  return { dice: [...n.dice, ...parsedExtras(spec).flatMap((e) => e.n.dice)], modifier: n.modifier };
}

export function buildResult(spec: RollSpec, n: Notation, dice: DieResult[], mode: RollResult['mode']): RollResult {
  const multiplier = spec.multiplier ?? 1;
  let at = diceCount(n);
  const extras: ExtraResult[] = parsedExtras(spec).map((e) => {
    const own = dice.slice(at, (at += diceCount(e.n)));
    return { label: e.label, notation: formatNotation(e.n), dice: own, modifier: e.n.modifier, total: diceSum(own) + e.n.modifier };
  });
  const main = dice.slice(0, diceCount(n));
  const total = (diceSum(main) + n.modifier) * multiplier + extras.reduce((s, e) => s + e.total, 0);
  return {
    multiplier,
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    title: spec.title,
    subtitle: spec.subtitle,
    notation: formatNotation(n),
    dice: main,
    modifier: n.modifier,
    parts: spec.parts ?? [],
    total,
    ...(extras.length ? { extras } : {}),
    at: Date.now(),
    mode,
  };
}

export function rollInstant(spec: RollSpec, rng: Rng = cryptoRng): RollResult | null {
  const n = parseNotation(spec.notation);
  return n ? buildResult(spec, n, rollDice(throwNotation(spec, n), rng), 'instant') : null;
}

export function partsOf(t: Total): RollPart[] {
  const label = (p: { source: string; type: string }) => {
    if (p.type === 'untyped') return p.source;
    return p.source.toLowerCase() === p.type ? `(${p.type})` : `${p.source} (${p.type})`;
  };
  return t.parts.filter((p) => p.applied).map((p) => ({ source: label(p), value: p.value }));
}

export const LOG_CAP = 200;

export function capLog(entries: RollResult[], max = LOG_CAP): RollResult[] {
  return entries.length > max ? entries.slice(entries.length - max) : entries;
}
