import type { DbBuff } from '../db/types';
import { make } from '../model/defaults';
import { uid } from '../model/id';
import type { BonusType, Character, Item, Macro } from '../model/types';

const norm = (s: string) => s.trim().toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, ' ');

export const consumableSpell = (name: string) =>
  name
    .trim()
    .replace(/^(potion|oil|scroll|wand|elixir)\s+of\s+/i, '')
    .replace(/\s*\(CL\s*\d+\)\s*$/i, '');

export function findBuff(buffs: DbBuff[], name: string): DbBuff | undefined {
  const n = norm(consumableSpell(name));
  return n ? buffs.find((b) => norm(b.name) === n) : undefined;
}

function buffNotes(b: DbBuff, fixedCl?: number): string {
  const usesCl = b.effects.some((e) => e.value.includes('@cl'));
  return [
    b.duration && `Duration ${b.duration}.`,
    b.extra.length && `Not applied: ${b.extra.join('; ')}.`,
    usesCl && (fixedCl ? `Caster level ${fixedCl}.` : 'Uses your caster level; edit it if someone else cast it.'),
  ]
    .filter(Boolean)
    .join(' ');
}

export function macroFromBuff(b: DbBuff, cl?: number): Macro {
  const value = (v: string) => (cl ? v.replaceAll('@cl', String(cl)) : v);
  return {
    ...make.macro(),
    name: b.name,
    category: b.category === 'feat' ? 'class' : b.category,
    effects: b.effects.map((e) => ({ id: uid(), key: e.key, value: value(e.value), type: e.type as BonusType })),
    situational: b.situational.map((n) => make.situationalNote(n.key, n.text)),
    notes: buffNotes(b, cl),
  };
}

export const macroFor = (c: Character, b: Pick<DbBuff, 'name'>) => c.macros.find((m) => norm(m.name) === norm(b.name));

export function switchOnBuff(c: Character, b: DbBuff, it?: Pick<Item, 'aura'>): Macro {
  let m = macroFor(c, b);
  if (!m) {
    m = macroFromBuff(b, it?.aura.cl || undefined);
    c.macros.push(m);
    m = c.macros[c.macros.length - 1];
  }
  m.active = true;
  return m;
}
