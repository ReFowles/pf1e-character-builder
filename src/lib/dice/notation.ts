export interface DiceTerm {
  count: number;
  sides: number;
  sign: 1 | -1;
}

export interface Notation {
  dice: DiceTerm[];
  modifier: number;
}

const MAX_DICE = 100;

export function parseNotation(input: string, allowFlat = false): Notation | null {
  const src = input.replace(/\s+/g, '').replace(/−/g, '-').toLowerCase();
  if (!src) return null;
  const re = /([+-]?)(?:(\d*)d(\d+)|(\d+))/g;
  const dice: DiceTerm[] = [];
  let modifier = 0;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    if (m.index !== last) return null;
    last = re.lastIndex;
    const sign: 1 | -1 = m[1] === '-' ? -1 : 1;
    if (m[3] !== undefined) {
      const count = m[2] === '' ? 1 : Number(m[2]);
      const sides = Number(m[3]);
      if (count < 1 || count > MAX_DICE || sides < 2 || sides > 1000) return null;
      dice.push({ count, sides, sign });
    } else modifier += sign * Number(m[4]);
  }
  if (last !== src.length || (!dice.length && !allowFlat)) return null;
  return { dice, modifier };
}

export function formatNotation(n: Notation): string {
  const terms = n.dice.map((t, i) => `${t.sign < 0 ? '-' : i ? '+' : ''}${t.count}d${t.sides}`);
  const mod = n.modifier ? `${n.modifier > 0 ? '+' : '-'}${Math.abs(n.modifier)}` : '';
  return terms.join('') + mod;
}

export function damageNotation(dice: string, bonus: number): string | null {
  const n = parseNotation(dice);
  return n ? formatNotation({ ...n, modifier: n.modifier + bonus }) : null;
}

export function critMultiplier(crit: string): number {
  const m = crit.match(/[x×]\s*(\d+)/i);
  return m ? Math.max(2, Number(m[1])) : 2;
}

export function multiplyNotation(n: Notation, times: number): Notation {
  return { dice: n.dice.map((t) => ({ ...t, count: t.count * times })), modifier: n.modifier * times };
}

export interface SpellDamage {
  damage: string;
  damageDicePerLevel: boolean;
  damageBonusPerLevel: number;
  damageMax: number;
  damageBonus: number;
}

export const spellLevels = (casterLevel: number, max: number) => Math.max(1, max > 0 ? Math.min(casterLevel, max) : casterLevel);

export function spellDamageNotation(s: SpellDamage, casterLevel: number): string | null {
  const n = parseNotation(s.damage);
  if (!n) return null;
  const levels = spellLevels(casterLevel, s.damageMax);
  const dice = s.damageDicePerLevel ? n.dice.map((t) => ({ ...t, count: Math.min(t.count * levels, 100) })) : n.dice;
  return formatNotation({ dice, modifier: n.modifier + s.damageBonus + s.damageBonusPerLevel * levels });
}

export const joinTerms = (terms: string[]) => terms.reduce((s, t, i) => s + (i && !t.startsWith('-') ? '+' : '') + t, '');

export function parseGroups(input: string): string[] | null {
  const src = input.replace(/\s+/g, '').replace(/−/g, '-').toLowerCase();
  if (!src) return null;
  const parts: string[] = [];
  let run = '';
  let inner = '';
  let open = false;
  const flush = () => {
    const plain = run.replace(/^\+|\+$/g, '');
    if (run && !plain && run !== '+') return false;
    if (plain) parts.push(plain);
    run = '';
    return true;
  };
  for (const ch of src) {
    if (ch === '(') {
      if (open || !flush()) return null;
      open = true;
    } else if (ch === ')') {
      if (!open) return null;
      parts.push(inner);
      inner = '';
      open = false;
    } else if (open) inner += ch;
    else run += ch;
  }
  if (open || !flush()) return null;
  const groups: string[] = [];
  for (const p of parts) {
    const n = parseNotation(p);
    if (!n) return null;
    groups.push(formatNotation(n));
  }
  return groups.length ? groups : null;
}
