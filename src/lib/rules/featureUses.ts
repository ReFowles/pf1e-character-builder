// Limited uses on class features and feats: copied from the rules data onto the
// sheet as Special Abilities, or as Resources for shared pools (ki, grit). Imported
// formulas use `@class.level` for "this class's level"; it becomes the sheet's
// `@class.<name>.level` when the feature is added.
import type { DbClassFeature, DbFeat, DbUses } from '../db/types';
import { make } from '../model/defaults';
import { uid } from '../model/id';
import type { Character, ClassDef, Origin, Resource, SpecialAbility } from '../model/types';
import { slug } from '../slug';
import { tryEvaluate } from './expr';
import { bonusRowsFor } from './featBonuses';
import { grantedFeat } from './progression';
import { CLASS_LEVEL } from './usesFormula';

export { CLASS_LEVEL, POOL_FEATURES, translateFormula, usePeriod } from './usesFormula';

/** A formula for this class on the sheet: `@class.level` → `@class.<name>.level`. */
export const forClass = (formula: string, k: Pick<ClassDef, 'name'>) => formula.replaceAll(CLASS_LEVEL, `@class.${slug(k.name)}.level`);

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const sameOrigin = (a: Origin | undefined, b: Origin) => !!a && a.kind === b.kind && a.ref === b.ref;

/** The Special Ability for a feature or feat with uses. */
export function abilityFrom(name: string, uses: DbUses, source: string, origin: Origin, notes = '', formula = (f: string) => f): SpecialAbility {
  return { ...make.specialAbility(), name, source, notes, origin, uses: [{ ...make.useCounter(), max: 0, maxExpr: formula(uses.max), per: uses.per }] };
}

/** The Resource for a pool feature. */
export function poolFrom(name: string, uses: DbUses, origin: Origin, notes = '', formula = (f: string) => f): Resource {
  return { ...make.resource(), name, maxExpr: formula(uses.max), notes, origin };
}

/** Where a class feature with uses goes on the sheet: a pool in Resources, or a Special Ability. */
export const featureTarget = (f: Pick<DbClassFeature, 'uses' | 'pool'>): 'pool' | 'ability' | null => (f.uses ? (f.pool ? 'pool' : 'ability') : null);

/** Whether a feature from this class is already on the sheet as a pool or ability (by name, or by origin). */
export function featureOnSheet(c: Character, k: ClassDef, name: string): boolean {
  const origin: Origin = { kind: 'class', ref: k.id };
  const matches = (x: { name: string; origin?: Origin }) => sameName(x.name, name) && (!x.origin || sameOrigin(x.origin, origin));
  return c.specialAbilities.some(matches) || c.resources.some(matches);
}

/** Put a class feature's uses on the sheet (once). Returns where it went, or null when it has none or is already there. */
export function addFeatureUses(c: Character, k: ClassDef, f: Pick<DbClassFeature, 'name' | 'uses' | 'pool' | 'summary'>): 'pool' | 'ability' | null {
  const target = featureTarget(f);
  if (!target || !f.uses || featureOnSheet(c, k, f.name)) return null;
  const origin: Origin = { kind: 'class', ref: k.id };
  const formula = (x: string) => forClass(x, k);
  // "The monk gains Stunning Fist as a bonus feat" says nothing about the ability, so it isn't copied into the notes.
  const notes = grantedFeat(f) ? '' : f.summary;
  if (target === 'pool') c.resources.push(poolFrom(f.name, f.uses, origin, notes, formula));
  else c.specialAbilities.push(abilityFrom(f.name, f.uses, k.name, origin, notes, formula));
  return target;
}

/** Whether a feat a class feature grants is on the sheet. */
export const bonusFeatOnSheet = (c: Pick<Character, 'feats'>, feat: string) => c.feats.some((x) => sameName(x.name, feat));

/** Put a feat a class feature grants in Feats (once), with its always-on bonus rows. Returns whether it was added. */
export function addBonusFeat(c: Character, k: Pick<ClassDef, 'name'>, feat: string, level: number): boolean {
  if (bonusFeatOnSheet(c, feat)) return false;
  c.feats.push({ ...make.feat(level), name: feat, source: `${k.name} bonus` });
  const rows = bonusRowsFor(feat, uid);
  if (rows.length && !c.bonuses.some((b) => b.source === rows[0].source)) c.bonuses.push(...rows);
  return true;
}

/** Put a feat's uses on the sheet as a Special Ability (once). */
export function addFeatUses(c: Character, feat: Pick<DbFeat, 'name' | 'uses' | 'summary'>): boolean {
  if (!feat.uses || c.specialAbilities.some((x) => sameName(x.name, feat.name))) return false;
  c.specialAbilities.push(abilityFrom(feat.name, feat.uses, 'Feat', { kind: 'feat', ref: feat.name }, feat.summary));
  return true;
}

/** Abilities and pools a class put on the sheet (for removing them with the class). */
export const fromClass = (c: Character, classId: string) => ({
  abilities: c.specialAbilities.filter((x) => x.origin?.kind === 'class' && x.origin.ref === classId),
  pools: c.resources.filter((x) => x.origin?.kind === 'class' && x.origin.ref === classId),
});

/** Take a removed class's abilities and pools off the sheet. */
export function removeClassUses(c: Character, classId: string): void {
  const own = (x: { origin?: Origin }) => x.origin?.kind === 'class' && x.origin.ref === classId;
  c.specialAbilities = c.specialAbilities.filter((x) => !own(x));
  c.resources = c.resources.filter((x) => !own(x));
}

const PER_LABEL: Record<string, string> = { round: 'per round', minute: 'per minute', hour: 'per hour', day: 'per day', week: 'per week', month: 'per month', year: 'per year', other: '' };
/** "7 per day" for a feature on this character (its class's level and current ability mods); '' when the formula fails. */
export function usesText(uses: DbUses, k: Pick<ClassDef, 'name'> | null, vars: Record<string, number>): string {
  const n = Math.floor(tryEvaluate(k ? forClass(uses.max, k) : uses.max, vars, NaN));
  return Number.isNaN(n) ? '' : [Math.max(0, n), PER_LABEL[uses.per]].filter(Boolean).join(' ');
}
