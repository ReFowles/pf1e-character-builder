import { describe, expect, it } from 'vitest';
import { make, newCharacter } from '../model/defaults';
import { normalize } from '../model/normalize';
import { derive } from './derive';
import { payCost, poolState, refillPools } from './pools';

function monk() {
  const c = newCharacter();
  const ki = { ...make.resource(), name: 'Ki', max: 3 };
  c.resources.push(ki);
  const step = { ...make.specialAbility(), name: 'Abundant Step', uses: [], costs: [make.poolCost(ki.id, 2)] };
  c.specialAbilities.push(step);
  return { c, ki, step };
}

describe('pool costs', () => {
  it('spends from the pool and refuses what it cannot cover', () => {
    const { c, ki, step } = monk();
    const maxes = derive(c).resources;
    expect(payCost(c, maxes, step.costs[0])).toBe(true);
    expect(ki.used).toBe(2);
    expect(poolState(c, maxes, ki.id)?.left).toBe(1);
    expect(payCost(c, maxes, step.costs[0])).toBe(false);
    expect(ki.used).toBe(2);
    refillPools(c);
    expect(ki.used).toBe(0);
  });

  it('reads a formula maximum from derive', () => {
    const { c, ki } = monk();
    ki.maxExpr = '5';
    expect(poolState(c, derive(c).resources, ki.id)?.max).toBe(5);
  });

  it('treats a deleted pool as missing', () => {
    const { c, step } = monk();
    c.resources = [];
    expect(poolState(c, {}, step.costs[0].resourceId)).toBeNull();
    expect(payCost(c, {}, step.costs[0])).toBe(false);
  });

  it('gives older special abilities no costs', () => {
    const c = normalize({ specialAbilities: [{ name: 'Rage', uses: [{ max: 7, per: 'day' }] }] });
    expect(c.specialAbilities[0].costs).toEqual([]);
  });
});
