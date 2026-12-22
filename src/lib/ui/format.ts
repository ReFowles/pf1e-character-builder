import type { Total } from '../rules/bonuses';
import { round2 } from '../rules/math';

export const fmt = (n: number) => (n >= 0 ? `+${n}` : `${n}`);

export function breakdown(t: Total): string {
  return t.parts
    .map((p) => `${fmt(p.value)} ${p.source}${p.type !== 'untyped' ? ` (${p.type})` : ''}${p.applied ? '' : ' — not stacking'}`)
    .join('\n');
}

export const lb = (n: number) => `${round2(n)} lb`;

export const gp = (n: number) => `${round2(n).toLocaleString(undefined, { maximumFractionDigits: 2 })} gp`;

export const plusNotation = (notation: string) => (/^[+-]/.test(notation) ? notation : `+${notation}`);

export function notesTip(notes: readonly { text: string; source: string }[] | undefined): string {
  if (!notes?.length) return '';
  return ['Situational (not included):', ...notes.map((n) => `${n.text}${n.source ? ` (${n.source})` : ''}`)].join('\n');
}

export const tipLines = (...lines: (string | undefined | false)[]) => lines.filter(Boolean).join('\n') || undefined;
