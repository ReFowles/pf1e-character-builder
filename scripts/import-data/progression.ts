const ORDINAL = /(\d+)(?:st|nd|rd|th)\b/gi;
const WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, other: 2 };

const ordinals = (s: string) => [...s.matchAll(ORDINAL)].map((m) => Number(m[1]));

const LEVEL_VARS = /@(?:class\.(?:unlevel|level)|attributes\.hd\.total|cl)\b/g;
const FUNCS: Record<string, (...a: number[]) => number> = {
  floor: Math.floor,
  ceil: Math.ceil,
  round: Math.round,
  abs: Math.abs,
  min: Math.min,
  max: Math.max,
  clamp: (v, lo, hi) => Math.min(Math.max(v, lo), hi),
};

function levelFormula(src: string): ((level: number) => number) | null {
  const body = src.replace(LEVEL_VARS, 'L').trim();
  if (!body || /@/.test(body) || !/^[\w\s+\-*/%().,]*$/.test(body)) return null;
  const ids = body.match(/[a-z_]\w*/gi) ?? [];
  if (!ids.every((id) => id === 'L' || id in FUNCS)) return null;
  if (!ids.includes('L')) return null;
  try {
    const fn = new Function(...Object.keys(FUNCS), 'L', `return (${body});`);
    const f = (level: number) => Number(fn(...Object.values(FUNCS), level));
    return Number.isFinite(f(1)) ? f : null;
  } catch {
    return null;
  }
}

interface Scaling {
  at: (level: number) => string;
  changes: number[];
}

function scaling(sys: Record<string, any>, first: number, max: number): Scaling | null {
  const candidates: { formula: string; format: (n: number) => string }[] = [];
  for (const a of Object.values<any>(sys.actions ?? {})) {
    for (const p of a?.damage?.parts ?? []) {
      const f = String(Array.isArray(p) ? p[0] : (p?.formula ?? ''));
      const m = f.match(/^\s*\((.+)\)\s*d\s*(\d+)\s*$/) ?? f.match(/^\s*([^d]+?)\s*d\s*(\d+)\s*$/);
      if (m) candidates.push({ formula: m[1], format: (n) => `+${n}d${m[2]}` });
    }
  }
  for (const c of Object.values<any>(sys.changes ?? {})) {
    if (c?.formula && c.target !== 'bonusFeats') candidates.push({ formula: String(c.formula), format: (n) => (n >= 0 ? `+${n}` : `${n}`) });
  }
  if (sys.uses?.maxFormula) {
    const per = sys.uses.per === 'day' ? '/day' : '';
    candidates.push({ formula: String(sys.uses.maxFormula), format: (n) => `${n}${per}` });
  }
  for (const c of candidates) {
    const f = levelFormula(c.formula);
    if (!f) continue;
    const changes = [first];
    for (let l = first + 1; l <= max; l++) if (f(l) !== f(l - 1)) changes.push(l);
    const everyLevel = changes.length > 4 && changes.slice(-4).every((l, i, a) => i === 0 || l === a[i - 1] + 1);
    if (changes.length < 2 || everyLevel) continue;
    return { at: (l) => c.format(f(l)), changes };
  }
  return null;
}

const NOT_PROGRESSION = /\b(?:must be|at least|minimum|prerequisite|caster level|character level|hit dice)\b/i;

export function textLevels(plain: string, first: number, max: number): number[] {
  const out = new Set<number>();
  let cap = max;
  for (const sentence of plain.split(/(?<=[.!?])\s+/)) {
    if (NOT_PROGRESSION.test(sentence)) continue;
    const upTo = sentence.match(/\bup to (\d+)(?:st|nd|rd|th) level\b/i) ?? sentence.match(/\bmaximum of [^.]*? at (\d+)(?:st|nd|rd|th) level\b/i);
    if (upTo) cap = Math.min(cap, Number(upTo[1]));
    const every = sentence.match(/\b(?:every|each)\s+(\w+)(?:-numbered)?\s+(?:[a-z]+\s+)?levels?\b(?:\s+of\s+[\w ]+?)?(?:\s+(?:thereafter|after|beyond|attained|gained)(?:\s+(?:after\s+)?(\d+)(?:st|nd|rd|th))?)?/i);
    if (every) {
      const w = every[1].toLowerCase();
      const from = every[3] ? Number(every[3]) : first;
      if (w === 'even' || w === 'odd') {
        for (let l = from + 1; l <= max; l++) if (l % 2 === (w === 'even' ? 0 : 1)) out.add(l);
      } else {
        const step = WORDS[w] ?? Number(w);
        if (step >= 2) for (let l = from + step; l <= max; l += step) out.add(l);
      }
    }
    for (const run of sentence.matchAll(/\d+(?:st|nd|rd|th)\*?(?:,?\s*(?:and|or)?\s*\d+(?:st|nd|rd|th)\*?)+/gi)) {
      for (const l of ordinals(run[0])) out.add(l);
    }
  }
  return [...out].filter((l) => l > first && l <= cap).sort((a, b) => a - b);
}

export interface FeatureLevels {
  levels: number[];
  labels?: string[];
}

export function featureLevels(name: string, sys: Record<string, any>, plain: string, first: number, max: number): FeatureLevels {
  const s = scaling(sys, first, max);
  const levels = s ? s.changes : [first, ...textLevels(plain, first, max)];
  return s ? { levels, labels: levels.map((l) => `${name} ${s.at(l)}`) } : { levels };
}

export const baseName = (name: string) => name.replace(/\s*\([A-Z]{2,4}\)\s*$/, '').trim();

export const archetypeFeatureName = (name: string) => name.replace(/\s*\([^)]*\)\s*$/, '').trim();

export const featureKey = (name: string) =>
  baseName(name)
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\b(\w+?)(ies|s)\b/g, (_, w: string, end: string) => (end === 'ies' ? `${w}y` : w))
    .trim();

export interface Replacement {
  name: string;
  levels?: number[];
}

const ORDINAL_WORD = /\b(\d+)(?:st|nd|rd|th)\b/g;
const ORDINAL_RUN_END = /(?:\b(?:\d+(?:st|nd|rd|th)|and|or|level)\s*)+$/;
const ORDINAL_TO_NAME = /^(?:\s*(?:\d+(?:st|nd|rd|th)|and|or|level)\b)*(?:\s+(?!(?:on|of|in|to|from|at|as|and|or)\b)[a-z]+)?\s*$/;
const OPTIONAL = /\b(?:can(?:'t|not)?|may|could)\b/i;

export function replacements(html: string, base: { id?: string; name: string; levels: number[] }[]): Replacement[] {
  const out: Replacement[] = [];
  const flat = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  for (const m of flat.matchAll(/\b(replaces?|in place of)\b([^.;]*)/gi)) {
    if (!/^replaces$/i.test(m[1]) && OPTIONAL.test(flat.slice(0, m.index).split(/[.;]/).pop() ?? '')) continue;
    const phrase = m[2].replace(/@UUID\[([^\]]*)\](?:\{([^}]*)\})?/g, (_, uuid: string, label?: string) => {
      const id = uuid.split('.').pop();
      return ` ${base.find((b) => b.id === id)?.name ?? label ?? ''} `;
    });
    let rest = ` ${featureKey(phrase)} `;
    const found: { name: string; at: number; steps?: number[] }[] = [];
    for (const f of [...base].sort((a, b) => b.name.length - a.name.length)) {
      const k = ` ${featureKey(f.name)} `;
      const at = k.trim().length < 3 ? -1 : rest.indexOf(k);
      if (at < 0 || found.some((x) => x.name === f.name)) continue;
      const steps = rest.slice(at + k.length).match(/^(?:\d{1,2} (?:and )?)+/)?.[0].match(/\d+/g)?.map((n) => f.levels[Number(n) - 1]).filter((l) => l);
      rest = `${rest.slice(0, at + 1)}${' '.repeat(k.length - 2)}${rest.slice(at + k.length - 1)}`;
      found.push({ name: f.name, at, ...(steps?.length ? { steps } : {}) });
    }
    found.sort((a, b) => a.at - b.at);
    const levels = new Map<string, Set<number>>();
    for (const o of rest.matchAll(ORDINAL_WORD)) {
      const prev = found.findLast((x) => x.at < o.index);
      const next = found.find((x) => x.at > o.index);
      const after = /\bat\s*$/.test(rest.slice(0, o.index).replace(ORDINAL_RUN_END, ''));
      const before = !!next && ORDINAL_TO_NAME.test(rest.slice(o.index + o[0].length, next.at + 1));
      const owner = (after ? prev : before ? next : undefined) ?? (found.length === 1 ? found[0] : undefined);
      if (owner) levels.set(owner.name, (levels.get(owner.name) ?? new Set()).add(Number(o[1])));
    }
    for (const f of found) {
      const at = f.steps ?? [...(levels.get(f.name) ?? [])];
      out.push(at.length ? { name: f.name, levels: at } : { name: f.name });
    }
  }
  const merged = new Map<string, Replacement>();
  for (const r of out) {
    const prev = merged.get(r.name);
    if (!prev) merged.set(r.name, r);
    else if (!prev.levels || !r.levels) merged.set(r.name, { name: r.name });
    else merged.set(r.name, { name: r.name, levels: [...new Set([...prev.levels, ...r.levels])].sort((a, b) => a - b) });
  }
  return [...merged.values()];
}

export interface TableRow {
  bab: string;
  fort: string;
  ref: string;
  will: string;
  special: string[];
  spells: string;
}

const cellText = (html: string) =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&ndash;|&mdash;/g, '—')
    .replace(/\s+/g, ' ')
    .trim();

function splitSpecial(s: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = '';
  for (const ch of s) {
    if (ch === '(') depth++;
    if (ch === ')') depth = Math.max(0, depth - 1);
    if ((ch === ',' || ch === ';') && !depth) {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  out.push(cur);
  return out.map((x) => x.trim()).filter((x) => x && !/^[—–-]+$/.test(x));
}

export function prestigeTable(html: string): TableRow[] {
  const table = html.match(/<table[\s\S]*?<\/table>/i)?.[0];
  if (!table) return [];
  const rows = [...table.matchAll(/<tr[\s\S]*?<\/tr>/gi)].map((r) => [...r[0].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((c) => cellText(c[1])));
  const head = rows.find((r) => r.some((c) => /^level$/i.test(c)));
  if (!head) return [];
  const col = (re: RegExp) => head.findIndex((c) => re.test(c));
  const ix = { bab: col(/base attack/i), fort: col(/^fort/i), ref: col(/^ref/i), will: col(/^will/i), special: col(/^special/i), spells: col(/spells/i) };
  const lvl = col(/^level$/i);
  const out: TableRow[] = [];
  for (const r of rows) {
    const n = Number(r[lvl]?.match(/^(\d+)(?:st|nd|rd|th)?$/i)?.[1]);
    if (n !== out.length + 1) continue;
    const at = (i: number) => (i >= 0 ? (r[i] ?? '') : '');
    const spells = at(ix.spells);
    out.push({ bab: at(ix.bab), fort: at(ix.fort), ref: at(ix.ref), will: at(ix.will), special: splitSpecial(at(ix.special)), spells: /^[—–-]*$/.test(spells) ? '' : spells });
  }
  return out;
}

export const specialKey = (s: string) =>
  featureKey(
    s
      .replace(/\s*\([^)]*\)/g, '')
      .replace(/\s+[+−-]?\d+(?:d\d+)?(?:\/(?:day|round))?(?:\s*(?:ft\.?|feet))?$/i, '')
      .replace(/\s+(?:\d+\/day|[ivx]+)$/i, ''),
  );

export function boldParagraphs(html: string, plain: (h: string) => string): Map<string, { name: string; text: string }> {
  const out = new Map<string, { name: string; text: string }>();
  const after = html.replace(/<table[\s\S]*?<\/table>/gi, '');
  let current: { name: string; text: string } | null = null;
  for (const p of after.split(/<\/p>/i)) {
    const m = p.match(/^\s*<p[^>]*>\s*<strong>([^<]{2,80})<\/strong>\s*:?([\s\S]*)$/i);
    if (m) {
      const name = m[1].replace(/:$/, '').trim();
      current = { name, text: plain(m[2]).replace(/^:\s*/, '') };
      out.set(featureKey(name.replace(/\s*\((?:Ex|Su|Sp)\)/i, '')), current);
    } else if (current) {
      const t = plain(p);
      if (t) current.text += `\n${t}`;
    }
  }
  return out;
}

export interface FeatureTable {
  title: string;
  head: string[];
  rows: string[][];
}

export function extractTables(html: string): { html: string; tables: FeatureTable[] } {
  const tables: FeatureTable[] = [];
  const rest = html.replace(/<table[\s\S]*?<\/table>/gi, (t) => {
    const title = cellText(t.match(/<caption[^>]*>([\s\S]*?)<\/caption>/i)?.[1] ?? '').replace(/^table:\s*/i, '');
    const rows = [...t.matchAll(/<tr[\s\S]*?<\/tr>/gi)].map((r) => ({
      header: !/<td/i.test(r[0]),
      cells: [...r[0].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((c) => cellText(c[1])),
    }));
    const head = rows[0]?.header ? rows.shift()!.cells : [];
    const body = rows.map((r) => r.cells).filter((r) => r.some(Boolean));
    if (body.length) tables.push({ title, head, rows: body });
    return '';
  });
  return { html: rest, tables };
}
