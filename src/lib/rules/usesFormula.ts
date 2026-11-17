// Translating limited-use formulas from the Foundry data into ours. No runtime
// imports, so the data importer (plain Node) can use it.
import type { UsePeriod } from '../model/types';

/** The owning class's level in an imported formula. */
export const CLASS_LEVEL = '@class.level';

const PERIODS: Record<string, UsePeriod> = { round: 'round', minute: 'minute', hour: 'hour', day: 'day', week: 'week', combat: 'other', charges: 'other' };
/** Foundry's `system.uses.per` as ours; null for kinds we don't track. */
export const usePeriod = (per: unknown): UsePeriod | null => PERIODS[String(per ?? '')] ?? null;

const ABILITY = '(str|dex|con|int|wis|cha)';
/** Foundry formula variables as ours; anything else makes the formula untranslatable. */
const VARS: [RegExp, string][] = [
  [/@class\.(unlevel|level)\b/g, CLASS_LEVEL],
  [new RegExp(`@abilities\\.${ABILITY}\\.mod\\b`, 'g'), '@$1.mod'],
  [/@attributes\.hd\.total\b/g, '@level'],
];
const OURS = new RegExp(`^(@level|@${ABILITY}\\.mod|${CLASS_LEVEL.replace('.', '\\.')})$`);

/** A Foundry max-uses formula in our terms, or null when it uses something we can't translate. */
export function translateFormula(formula: unknown): string | null {
  let f = String(formula ?? '').trim();
  if (!f) return null;
  for (const [re, to] of VARS) f = f.replace(re, to);
  const refs = f.match(/@[\w.]+/g) ?? [];
  return refs.every((r) => OURS.test(r)) && /^[\w\s@.+\-*/(),]+$/.test(f) ? f : null;
}

/** Shared pools other abilities spend from: these become Resources, not Special Abilities. */
export const POOL_FEATURES = /^(ki pool|arcane pool|grit|panache|phrenic pool|luck pool|inspiration|mental focus|arcane reservoir|eldritch pool|martial flexibility)\b/i;

