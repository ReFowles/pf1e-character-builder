import { describe, expect, it } from 'vitest';
import classesJson from '../../../public/data/classes.json';
import type { DbClass } from '../db/types';
import { make, newCharacter } from '../model/defaults';
import { derive } from './derive';
import { addBonusFeat, addFeatUses, addFeatureUses, featureOnSheet, fromClass, removeClassUses, translateFormula } from './featureUses';

const classes = classesJson as unknown as DbClass[];
const feature = (cls: string, name: string) => classes.find((c) => c.name === cls)!.features.find((f) => f.name === name)!;

describe('translating Foundry use formulas', () => {
  it('maps class level, ability mods and hit dice', () => {
    expect(translateFormula('4 + @abilities.con.mod + (2 * (@class.unlevel - 1))')).toBe('4 + @con.mod + (2 * (@class.level - 1))');
    expect(translateFormula('floor((@attributes.hd.total - 1) / 3) + 1')).toBe('floor((@level - 1) / 3) + 1');
    expect(translateFormula('3')).toBe('3');
  });

  it('refuses what it cannot map', () => {
    expect(translateFormula('@skills.kpl.rank')).toBeNull();
    expect(translateFormula('@abilities.con.baseMod')).toBeNull();
    expect(translateFormula('')).toBeNull();
  });
});

describe('class features with uses', () => {
  function barbarianMonk() {
    const c = newCharacter();
    c.abilities.con.base = 14;
    c.abilities.wis.base = 16;
    const barb = { ...make.classDef(), name: 'Barbarian' };
    const monk = { ...make.classDef(), name: 'Monk' };
    c.classes = [barb, monk];
    c.levels = [barb, barb, barb, monk, monk, monk, monk].map((k) => make.level(k.id));
    return { c, barb, monk };
  }

  it('adds Rage as a Special Ability scaled by its own class level', () => {
    const { c, barb } = barbarianMonk();
    expect(addFeatureUses(c, barb, feature('Barbarian', 'Rage'))).toBe('ability');
    const rage = c.specialAbilities.at(-1)!;
    expect(rage.origin).toEqual({ kind: 'class', ref: barb.id });
    // 4 + Con 2 + 2 × (3 − 1) rounds per day.
    expect(derive(c).uses[rage.uses[0].id]).toBe(10);
    expect(addFeatureUses(c, barb, feature('Barbarian', 'Rage'))).toBeNull();
  });

  it('tracks Stunning Fist at the monk formula without the "gains a bonus feat" text', () => {
    const { c, monk } = barbarianMonk();
    expect(addFeatureUses(c, monk, feature('Monk', 'Stunning Fist'))).toBe('ability');
    const fist = c.specialAbilities.at(-1)!;
    expect(fist.notes).toBe('');
    // Monk 4 + floor(3 other levels / 4).
    expect(derive(c).uses[fist.uses[0].id]).toBe(4);
  });

  it('puts a granted feat in Feats once, marked as the class bonus', () => {
    const { c, monk } = barbarianMonk();
    expect(addBonusFeat(c, monk, 'Stunning Fist', 4)).toBe(true);
    expect(c.feats.at(-1)).toMatchObject({ name: 'Stunning Fist', level: 4, source: 'Monk bonus' });
    expect(addBonusFeat(c, monk, 'stunning fist', 4)).toBe(false);
  });

  it('adds Ki Pool as a Resource, not a Special Ability', () => {
    const { c, monk } = barbarianMonk();
    const ki = feature('Monk', 'Ki Pool');
    expect(ki.pool).toBe(true);
    expect(addFeatureUses(c, monk, ki)).toBe('pool');
    expect(c.specialAbilities.some((x) => x.name === 'Ki Pool')).toBe(false);
    const pool = c.resources.at(-1)!;
    // floor(4 / 2) + Wis 3.
    expect(derive(c).resources[pool.id]).toBe(5);
    expect(featureOnSheet(c, monk, 'Ki Pool')).toBe(true);
  });

  it('removes a class’s abilities and pools with it, and nothing else', () => {
    const { c, barb, monk } = barbarianMonk();
    addFeatureUses(c, barb, feature('Barbarian', 'Rage'));
    addFeatureUses(c, monk, feature('Monk', 'Ki Pool'));
    c.specialAbilities.push({ ...make.specialAbility(), name: 'Hand-made' });
    expect(fromClass(c, monk.id).pools).toHaveLength(1);
    removeClassUses(c, monk.id);
    expect(c.resources.some((r) => r.name === 'Ki Pool')).toBe(false);
    expect(c.specialAbilities.map((x) => x.name)).toContain('Rage');
    expect(c.specialAbilities.map((x) => x.name)).toContain('Hand-made');
  });

  it('adds a feat’s uses once', () => {
    const c = newCharacter();
    const feat = { name: 'Combat Reflexes', summary: '', uses: { max: '1 + max(0, @dex.mod)', per: 'round' as const } };
    expect(addFeatUses(c, feat)).toBe(true);
    expect(addFeatUses(c, feat)).toBe(false);
    expect(c.specialAbilities[0].uses[0].per).toBe('round');
  });
});
