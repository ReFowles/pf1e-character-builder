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

export const forClass = (formula: string, k: Pick<ClassDef, 'name'>) => formula.replaceAll(CLASS_LEVEL, `@class.${slug(k.name)}.level`);

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const sameOrigin = (a: Origin | undefined, b: Origin) => !!a && a.kind === b.kind && a.ref === b.ref;

export function abilityFrom(name: string, uses: DbUses, source: string, origin: Origin, notes = '', formula = (f: string) => f): SpecialAbility {
  return { ...make.specialAbility(), name, source, notes, origin, uses: [{ ...make.useCounter(), max: 0, maxExpr: formula(uses.max), per: uses.per }] };
}

export function poolFrom(name: string, uses: DbUses, origin: Origin, notes = '', formula = (f: string) => f): Resource {
  return { ...make.resource(), name, maxExpr: formula(uses.max), notes, origin };
}

export const featureTarget = (f: Pick<DbClassFeature, 'uses' | 'pool'>): 'pool' | 'ability' | null => (f.uses ? (f.pool ? 'pool' : 'ability') : null);

export function featureOnSheet(c: Character, k: ClassDef, name: string): boolean {
  const origin: Origin = { kind: 'class', ref: k.id };
  const matches = (x: { name: string; origin?: Origin }) => sameName(x.name, name) && (!x.origin || sameOrigin(x.origin, origin));
  return c.specialAbilities.some(matches) || c.resources.some(matches);
}

export function addFeatureUses(c: Character, k: ClassDef, f: Pick<DbClassFeature, 'name' | 'uses' | 'pool' | 'summary'>): 'pool' | 'ability' | null {
  const target = featureTarget(f);
  if (!target || !f.uses || featureOnSheet(c, k, f.name)) return null;
  const origin: Origin = { kind: 'class', ref: k.id };
  const formula = (x: string) => forClass(x, k);
  const notes = grantedFeat(f) ? '' : f.summary;
  if (target === 'pool') c.resources.push(poolFrom(f.name, f.uses, origin, notes, formula));
  else c.specialAbilities.push(abilityFrom(f.name, f.uses, k.name, origin, notes, formula));
  return target;
}

export const bonusFeatOnSheet = (c: Pick<Character, 'feats'>, feat: string) => c.feats.some((x) => sameName(x.name, feat));

export function addBonusFeat(c: Character, k: Pick<ClassDef, 'name'>, feat: string, level: number): boolean {
  if (bonusFeatOnSheet(c, feat)) return false;
  c.feats.push({ ...make.feat(level), name: feat, source: `${k.name} bonus` });
  const rows = bonusRowsFor(feat, uid);
  if (rows.length && !c.bonuses.some((b) => b.source === rows[0].source)) c.bonuses.push(...rows);
  return true;
}

export function addFeatUses(c: Character, feat: Pick<DbFeat, 'name' | 'uses' | 'summary'>): boolean {
  if (!feat.uses || c.specialAbilities.some((x) => sameName(x.name, feat.name))) return false;
  c.specialAbilities.push(abilityFrom(feat.name, feat.uses, 'Feat', { kind: 'feat', ref: feat.name }, feat.summary));
  return true;
}

export const fromClass = (c: Character, classId: string) => ({
  abilities: c.specialAbilities.filter((x) => x.origin?.kind === 'class' && x.origin.ref === classId),
  pools: c.resources.filter((x) => x.origin?.kind === 'class' && x.origin.ref === classId),
});

export function removeClassUses(c: Character, classId: string): void {
  const own = (x: { origin?: Origin }) => x.origin?.kind === 'class' && x.origin.ref === classId;
  c.specialAbilities = c.specialAbilities.filter((x) => !own(x));
  c.resources = c.resources.filter((x) => !own(x));
}

const PER_LABEL: Record<string, string> = { round: 'per round', minute: 'per minute', hour: 'per hour', day: 'per day', week: 'per week', month: 'per month', year: 'per year', other: '' };
export function usesText(uses: DbUses, k: Pick<ClassDef, 'name'> | null, vars: Record<string, number>): string {
  const n = Math.floor(tryEvaluate(k ? forClass(uses.max, k) : uses.max, vars, NaN));
  return Number.isNaN(n) ? '' : [Math.max(0, n), PER_LABEL[uses.per]].filter(Boolean).join(' ');
}
