import { describe, expect, it } from 'vitest';
import { make, newCharacter } from '../model/defaults';
import { derive } from './derive';
import { effectiveAcp, gearValue, isMasterwork } from './gear';

describe('gear', () => {
  it('prices masterwork and enhanced weapons', () => {
    const w = { ...make.weapon(), price: 15 };
    expect(gearValue(w, 'weapon')).toBe(15);
    expect(gearValue({ ...w, masterwork: true }, 'weapon')).toBe(315);
    // +1 longsword: 15 + 300 (masterwork, implied) + 2,000
    expect(gearValue({ ...w, enhancement: 1 }, 'weapon')).toBe(2315);
    expect(gearValue({ ...w, enhancement: 3, masterwork: true }, 'weapon')).toBe(15 + 300 + 18000);
  });

  it('prices masterwork and enhanced armor', () => {
    const a = { ...make.armor(), price: 200 };
    expect(gearValue({ ...a, masterwork: true }, 'armor')).toBe(350);
    expect(gearValue({ ...a, enhancement: 2 }, 'armor')).toBe(200 + 150 + 4000);
  });

  it('treats enhanced gear as masterwork', () => {
    expect(isMasterwork({ masterwork: false, enhancement: 1 })).toBe(true);
    expect(isMasterwork({ masterwork: false, enhancement: 0 })).toBe(false);
  });

  it('eases the armor check penalty by 1, down to 0', () => {
    expect(effectiveAcp({ masterwork: false, enhancement: 0, checkPenalty: -4 })).toBe(-4);
    expect(effectiveAcp({ masterwork: true, enhancement: 0, checkPenalty: -4 })).toBe(-3);
    expect(effectiveAcp({ masterwork: false, enhancement: 1, checkPenalty: -4 })).toBe(-3);
    expect(effectiveAcp({ masterwork: true, enhancement: 0, checkPenalty: 0 })).toBe(0);
  });

  it('masterwork gives +1 to attack that never stacks with an enhancement', () => {
    const c = newCharacter();
    c.weapons = [{ ...make.weapon(), damage: '1d8' }];
    const id = c.weapons[0].id;
    const plain = derive(c).weapons[id].attackBreakdown.total;
    c.weapons[0].masterwork = true;
    expect(derive(c).weapons[id].attackBreakdown.total).toBe(plain + 1);
    c.weapons[0].enhancement = 2;
    expect(derive(c).weapons[id].attackBreakdown.total).toBe(plain + 2);
    // Masterwork is attack only: damage is unchanged without an enhancement.
    c.weapons[0].enhancement = 0;
    expect(derive(c).weapons[id].damageBonus).toBe(derive({ ...c, weapons: [{ ...c.weapons[0], masterwork: false }] }).weapons[id].damageBonus);
  });

  it('totals wealth and the check penalty from the adjusted values', () => {
    const c = newCharacter();
    c.armor = [{ ...make.armor(), price: 200, checkPenalty: -4, masterwork: true }];
    const d = derive(c);
    expect(d.wealth.armor).toBe(350);
    expect(d.acp).toBe(-3);
    expect(d.armor[c.armor[0].id]).toMatchObject({ checkPenalty: -3, value: 350 });
  });
});

describe('quantity', () => {
  it('counts each carried weapon and armor piece in weight and value', () => {
    const c = newCharacter();
    c.weapons = [{ ...make.weapon(), weight: 1, price: 2, quantity: 3 }];
    c.armor = [{ ...make.armor('shield'), weight: 5, price: 3, quantity: 2 }];
    const d = derive(c);
    expect(d.weight.weapons).toBe(3);
    expect(d.weight.armor).toBe(10);
    expect(d.wealth.weapons).toBe(6);
    expect(d.wealth.armor).toBe(6);
  });
});

describe('ammunition', () => {
  const arrow = { masterwork: false, enhancement: 0, price: 0.05 };
  it('prices a piece: masterwork +6 gp, enhancement at the weapon cost for 50', () => {
    expect(gearValue(arrow, 'ammo')).toBe(0.05);
    expect(gearValue({ ...arrow, masterwork: true }, 'ammo')).toBe(6.05);
    // +1: 6 masterwork + 2,000 / 50.
    expect(gearValue({ ...arrow, enhancement: 1 }, 'ammo')).toBe(46.05);
    expect(gearValue({ ...arrow, enhancement: 2 }, 'ammo')).toBe(166.05);
  });
});

