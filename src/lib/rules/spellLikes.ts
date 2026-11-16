// Spell-like abilities named in racial trait text ("Drow can cast Dancing Lights,
// Darkness and Faerie Fire once each per day"). Standalone, because the data
// importer runs it too: it checks names against the real spell list, so text
// that only looks like one ("can use his tail once per day") is dropped.

/** A spell-like ability a racial trait grants. `perDay` is 0 for at-will and constant ones. */
export interface SpellLike {
  name: string;
  mode: 'day' | 'at will' | 'constant';
  perDay: number;
}

const TIMES: Record<string, number> = { once: 1, one: 1, twice: 2, two: 2, thrice: 3, three: 3, four: 4, five: 5 };

/** Uses per day a trait mentions ("once per day", "3/day"), or 0. */
export function usesPerDay(text: string): number {
  const m = /\b(once|twice|thrice|one|two|three|four|five|\d+)\s*(?:times\s*)?(?:\/|per\s+)\s*day\b/i.exec(text);
  if (!m) return 0;
  return TIMES[m[1].toLowerCase()] ?? Number(m[1]);
}

/** Returns a spell's proper name, or nothing for text that isn't a spell. */
export type Known = (name: string) => string | undefined;

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

const PER_DAY = '(?:once|twice|thrice|one|two|three|four|five|\\d+)(?:\\s+times)?(?:,?\\s+each)?\\s*(?:per\\s+day|\\/\\s*day)(?:\\s+each)?';
const FREQ = `(?:${PER_DAY}|(?:each\\s+)?at will|constant)`;
// "1/day—a, b and c", "At will–a, b; 1/day–c": a frequency, a dash, then the spells.
const LISTED = new RegExp(`(${PER_DAY}|at will|constant)\\s*[—–-]+\\s*([^;.]+)`, 'gi');
// "can use A and B once per day", "can cast A, B and C each at will".
const SENTENCE = new RegExp(`\\b(?:can|could|may)\\s+(?:also\\s+)?(?:use|cast)\\s+([^.;:]+?),?\\s+(${FREQ})`, 'gi');
// "have Detect Magic as a constant spell-like ability".
const CONSTANT = /\b(?:have|has|gains?)\s+([^.;:]+?)\s+as a constant spell-like ability/gi;
/** Spell names in a list, spelled as `known` has them ("Purify Food and Drink" is tried whole before splitting on "and"). */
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

/** The individual spells a racial trait grants as spell-like abilities. `known` gives a spell's proper name. */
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
