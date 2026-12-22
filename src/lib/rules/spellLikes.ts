export interface SpellLike {
  name: string;
  mode: 'day' | 'at will' | 'constant';
  perDay: number;
}

const TIMES: Record<string, number> = { once: 1, one: 1, twice: 2, two: 2, thrice: 3, three: 3, four: 4, five: 5 };

export function usesPerDay(text: string): number {
  const m = /\b(once|twice|thrice|one|two|three|four|five|\d+)\s*(?:times\s*)?(?:\/|per\s+)\s*day\b/i.exec(text);
  if (!m) return 0;
  return TIMES[m[1].toLowerCase()] ?? Number(m[1]);
}

export type Known = (name: string) => string | undefined;

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

const PER_DAY = '(?:once|twice|thrice|one|two|three|four|five|\\d+)(?:\\s+times)?(?:,?\\s+each)?\\s*(?:per\\s+day|\\/\\s*day)(?:\\s+each)?';
const FREQ = `(?:${PER_DAY}|(?:each\\s+)?at will|constant)`;
const LISTED = new RegExp(`(${PER_DAY}|at will|constant)\\s*[—–-]+\\s*([^;.]+)`, 'gi');
const SENTENCE = new RegExp(`\\b(?:can|could|may)\\s+(?:also\\s+)?(?:use|cast)\\s+([^.;:]+?),?\\s+(${FREQ})`, 'gi');
const CONSTANT = /\b(?:have|has|gains?)\s+([^.;:]+?)\s+as a constant spell-like ability/gi;
function spellNames(list: string, known: Known): string[] {
  const clean = (x: string) => x.replace(/^(?:and|or)\s+/i, '').replace(/(?<=[a-z])[A-Z]{2,5}$/, '').replace(/\s+/g, ' ').trim();
  const out: string[] = [];
  for (const part of list.replace(/\([^)]*\)/g, ' ').split(/\s*,\s*|\s*&\s*/)) {
    const whole = clean(part);
    const names = known(whole) ? [whole] : whole.split(/\s+and\s+/i).map(clean);
    for (const n of names) {
      const spelled = n && known(n);
      if (spelled) out.push(spelled);
    }
  }
  return out;
}

function frequency(f: string): Pick<SpellLike, 'mode' | 'perDay'> {
  if (/at will/i.test(f)) return { mode: 'at will', perDay: 0 };
  if (/constant/i.test(f)) return { mode: 'constant', perDay: 0 };
  return { mode: 'day', perDay: usesPerDay(f) || 1 };
}

export function parseSpellLikes(t: { name: string; text: string }, known: Known): SpellLike[] {
  if (!/spell-like|\bcast\b|\bmagic\b/i.test(`${t.name} ${t.text}`)) return [];
  const out: SpellLike[] = [];
  const add = (list: string, f: string) => {
    for (const name of spellNames(list, known)) if (!out.some((x) => sameName(x.name, name))) out.push({ name, ...frequency(f) });
  };
  const text = t.text.replace(/\([^)]*\)/g, ' ');
  for (const m of text.matchAll(LISTED)) add(m[2], m[1]);
  for (const m of text.matchAll(SENTENCE)) add(m[1], m[2]);
  for (const m of text.matchAll(CONSTANT)) add(m[1], 'constant');
  return out;
}
