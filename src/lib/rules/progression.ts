import type { DbArchetype, DbClass, DbFeatureTable, DbUses } from '../db/types';
import type { BabProgression, Character, ClassDef, Save } from '../model/types';
import { SAVES } from '../model/types';
import { slug } from '../slug';
import { levelClassIds } from './gestalt';
import { SPELL_TABLE_BY_ID, PRESET_SPELL_TABLE } from './spellTables';
import { babFor, iteratives, saveFor } from './tables';

export interface ProgressionFeature {
  name: string;
  label: string;
  first: boolean;
  archetype?: string;
  replacedBy?: string;
  summary: string;
  description: string;
  tables?: DbFeatureTable[];
  uses?: DbUses;
  pool?: true;
}

export interface ProgressionRow {
  level: number;
  bab: string;
  saves: Record<Save, string>;
  features: ProgressionFeature[];
  perDay: (number | null)[] | null;
  known: (number | null)[] | null;
  spellsText: string;
}

export interface Progression {
  rows: ProgressionRow[];
  spellLevels: number[];
  conflicts: string[];
}

const signed = (n: number) => (n >= 0 ? `+${n}` : `${n}`);

export function findDbClass(rows: DbClass[], k: Pick<ClassDef, 'name' | 'presetId'>): DbClass | undefined {
  const name = k.name.trim().toLowerCase();
  if (!name && !k.presetId) return undefined;
  return (
    rows.find((r) => r.id === k.presetId) ??
    rows.find((r) => r.name.toLowerCase() === name) ??
    rows.find((r) => r.id === slug(k.name))
  );
}

export const archetypesFor = (all: DbArchetype[], classId: string) => all.filter((a) => a.classId === classId);

export function spellTableFor(c: Pick<Character, 'spellcasting'>, k: Pick<ClassDef, 'id' | 'name' | 'presetId'>): string {
  return c.spellcasting.find((b) => b.classId === k.id)?.table || PRESET_SPELL_TABLE[k.presetId ?? ''] || PRESET_SPELL_TABLE[slug(k.name)] || '';
}

export function progression(
  k: DbClass,
  sheet: { bab: BabProgression; goodSaves: Save[]; spellTable?: string },
  archetypes: DbArchetype[] = [],
): Progression {
  const max = k.table?.length || k.maxLevel || 20;
  const spellTable = SPELL_TABLE_BY_ID[sheet.spellTable ?? ''];

  const replaced = new Map<string, { by: string; levels?: number[] }[]>();
  for (const a of archetypes)
    for (const f of a.features)
      for (const r of f.replaces) {
        const list = replaced.get(r.name) ?? [];
        list.push({ by: a.name, levels: r.levels });
        replaced.set(r.name, list);
      }
  const overlap = (a: { levels?: number[] }, b: { levels?: number[] }) => !a.levels || !b.levels || a.levels.some((l) => b.levels!.includes(l));
  const conflicts = [...replaced]
    .map(([name, list]) => [name, [...new Set(list.filter((x) => list.some((y) => y.by !== x.by && overlap(x, y))).map((x) => x.by))]] as const)
    .filter(([, by]) => by.length > 1)
    .map(([name, by]) => `${name}: ${by.join(', ')}`);
  const replacedAt = (name: string, level: number) => replaced.get(name)?.find((r) => !r.levels || r.levels.includes(level))?.by;

  const rows: ProgressionRow[] = [];
  for (let level = 1; level <= max; level++) {
    const t = k.table?.[level - 1];
    const features: ProgressionFeature[] = [];
    const add = (f: DbClass['features'][number], archetype?: string) => {
      const i = f.levels.indexOf(level);
      if (i < 0) return;
      features.push({
        name: f.name,
        label: f.labels?.[i] ?? f.name,
        first: i === 0,
        ...(archetype ? { archetype } : { replacedBy: replacedAt(f.name, level) }),
        summary: f.summary,
        description: f.description,
        tables: f.tables,
        ...(f.uses ? { uses: f.uses } : {}),
        ...(f.pool ? { pool: f.pool } : {}),
      });
    };
    for (const f of k.features) add(f);
    for (const a of archetypes) for (const f of a.features) add(f, a.name);

    rows.push({
      level,
      bab: t?.bab || iteratives(babFor(sheet.bab, level)).map(signed).join('/'),
      saves: Object.fromEntries(SAVES.map((s) => [s, t?.[s] || signed(saveFor(sheet.goodSaves.includes(s), level))])) as Record<Save, string>,
      features,
      perDay: spellTable?.perDay[level - 1] ?? null,
      known: spellTable?.known?.[level - 1] ?? null,
      spellsText: t?.spells ?? '',
    });
  }
  const spellLevels = spellTable
    ? Array.from({ length: 10 }, (_, s) => s).filter((s) => rows.some((r) => r.perDay?.[s] != null || r.known?.[s] != null))
    : [];
  return { rows, spellLevels, conflicts };
}

export function isFeature(entry: string, feature: string): boolean {
  const n = entry.trim().toLowerCase();
  const f = feature.trim().toLowerCase();
  return n === f || (n.startsWith(`${f} `) && /^[+−-]?\d/.test(n.slice(f.length + 1)));
}

export function grantedFeat(f: { name: string; summary?: string; description?: string }): string | null {
  const m = /gains? (?:the )?(.{1,60}?)(?: feat)? as a bonus feat/i.exec(`${f.summary ?? ''} ${f.description ?? ''}`);
  if (!m) return null;
  const feat = m[1].replace(/\s*\([^)]*\d[^)]*\)$/, '').replace(/(?<=[a-z])[A-Z]{2,4}$/, '').trim();
  return feat.toLowerCase() === f.name.trim().toLowerCase() ? feat : null;
}

export function universalGains(characterLevel: number): { feat: boolean; ability: boolean } {
  return { feat: characterLevel % 2 === 1, ability: characterLevel > 0 && characterLevel % 4 === 0 };
}

export function characterLevelsFor(c: Pick<Character, 'gestalt' | 'classes' | 'levels'>, classId: string, max: number): number[] {
  const out: number[] = [];
  c.levels.forEach((l, i) => {
    if (levelClassIds(c, l).includes(classId)) out.push(i + 1);
  });
  let next = c.levels.length;
  while (out.length < max) out.push(++next);
  return out.slice(0, max);
}

export function spellGains(rows: ProgressionRow[], level: number): { perDay: number[]; known: { level: number; count: number }[]; newLevels: number[] } {
  const now = rows[level - 1];
  const before = rows[level - 2];
  const out = { perDay: [] as number[], known: [] as { level: number; count: number }[], newLevels: [] as number[] };
  if (!now) return out;
  for (let s = 0; s < 10; s++) {
    const p = now.perDay?.[s];
    const q = before?.perDay?.[s];
    if (p != null && (q == null || p > q)) out.perDay.push(s);
    if (p != null && q == null) out.newLevels.push(s);
    const kn = now.known?.[s] ?? 0;
    const kb = before?.known?.[s] ?? 0;
    if (kn > kb) out.known.push({ level: s, count: kn - kb });
  }
  return out;
}
