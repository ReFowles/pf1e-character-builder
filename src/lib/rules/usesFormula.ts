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


/** Functions our evaluator has (rules/expr.ts). */
const FUNCTIONS = new Set(['floor', 'ceil', 'round', 'abs', 'min', 'max', 'clamp']);

/**
 * A Foundry buff formula in our terms, or null when it can't be read: `@item.level` (the
 * buff's level, set to the caster level) becomes `@cl`, a plain class tag `@classes.monk.level`
 * becomes `@class.monk.level`. Conditionals (`if`, `gte`, `lookup`) aren't supported.
 */
export function translateBuffFormula(formula: unknown): string | null {
  let f = String(formula ?? '').trim();
  if (!f) return null;
  f = f
    .replace(/@item\.level\b/g, '@cl')
    .replace(new RegExp(`@abilities\\.${ABILITY}\\.mod\\b`, 'g'), '@$1.mod')
    .replace(/@attributes\.hd\.total\b/g, '@level')
    .replace(/@attributes\.bab\.total\b/g, '@bab')
    .replace(/@classes\.([a-z]+)\.level\b/g, '@class.$1.level');
  const refsOk = (f.match(/@[\w.]+/g) ?? []).every((r) => new RegExp(`^(@level|@bab|@cl|@${ABILITY}\\.mod|@class\\.[a-z]+\\.level)$`).test(r));
  const fnsOk = (f.match(/[a-z]+(?=\()/gi) ?? []).every((fn) => FUNCTIONS.has(fn));
  return refsOk && fnsOk && /^[\w\s@.+\-*/(),]+$/.test(f) ? f : null;
}
