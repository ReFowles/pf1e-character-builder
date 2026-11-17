import { describe, expect, it } from 'vitest';
import { make, newCharacter } from '../model/defaults';
import type { ArmorPiece, Weapon } from '../model/types';
import { derive } from './derive';
import { effectiveAcp, gearValue, plainPrice } from './gear';

// One test per material, against the SRD's special materials page.
const longsword = (extra: Partial<Weapon> = {}): Weapon => ({ ...make.weapon(), name: 'Longsword', price: 15, weight: 4, handedness: 'one-handed', ...extra });
const breastplate = (extra: Partial<ArmorPiece> = {}): ArmorPiece => ({ ...make.armor('armor'), name: 'Breastplate', price: 200, weight: 30, acBonus: 6, maxDex: 3, checkPenalty: -4, spellFailure: 25, category: 'medium', ...extra });
const heavyShield = (extra: Partial<ArmorPiece> = {}): ArmorPiece => ({ ...make.armor('shield'), name: 'Heavy wooden shield', price: 7, weight: 10, acBonus: 2, checkPenalty: -2, spellFailure: 15, category: 'heavy shield', ...extra });

describe('special materials', () => {
  it('adamantine: +3,000 gp weapons, +10,000 gp medium armor (masterwork included), DR 2/—, +60 gp a piece of ammo', () => {
    expect(gearValue(longsword({ material: 'adamantine' }), 'weapon')).toBe(3015);
    expect(gearValue(breastplate({ material: 'adamantine' }), 'armor')).toBe(10200);
    expect(gearValue({ ...make.ammo(), price: 0.05, material: 'adamantine' }, 'ammo')).toBe(60.05);
    const c = newCharacter();
    c.armor = [breastplate({ material: 'adamantine' })];
    const d = derive(c);
    expect(d.armorDr).toBe(2);
    // Masterwork is part of it: check penalty 1 lower.
    expect(d.armor[c.armor[0].id].checkPenalty).toBe(-3);
  });

  it('cold iron: twice the weapon price, +2,000 gp for the first enhancement', () => {
    expect(gearValue(longsword({ material: 'cold-iron' }), 'weapon')).toBe(30);
    // 30 + 300 masterwork + 2,000 (+1) + 2,000 (cold iron surcharge).
    expect(gearValue(longsword({ material: 'cold-iron', enhancement: 1 }), 'weapon')).toBe(4330);
  });

  it('darkwood: half weight, +10 gp per pound on the masterwork item, shields 2 easier', () => {
    const shield = heavyShield({ material: 'darkwood' });
    expect(gearValue(shield, 'armor')).toBe(7 + 150 + 100);
    expect(effectiveAcp(shield)).toBe(0);
    const c = newCharacter();
    c.armor = [shield];
    expect(derive(c).armor[shield.id].weight).toBe(5);
  });

  it('dragonhide: twice the price of masterwork armor of its type', () => {
    expect(gearValue(breastplate({ material: 'dragonhide' }), 'armor')).toBe(700);
  });

  it('mithral: +4,000 gp medium armor, half weight, one category lighter, max Dex +2, check penalty 3 lower, spell failure −10%', () => {
    const plate = breastplate({ material: 'mithral' });
    expect(gearValue(plate, 'armor')).toBe(4200);
    expect(gearValue(heavyShield({ material: 'mithral' }), 'armor')).toBe(1007);
    expect(gearValue(longsword({ material: 'mithral' }), 'weapon')).toBe(15 + 500 * 4);
    const c = newCharacter();
    c.speeds.base = 30;
    c.armor = [plate];
    const d = derive(c);
    expect(d.armor[plate.id]).toMatchObject({ weight: 15, maxDex: 5, spellFailure: 15, category: 'light', checkPenalty: -1 });
    expect(d.maxDex).toBe(5);
    // Light for movement: no speed reduction.
    expect(d.speed.base).toBe(30);
  });

  it('alchemical silver: +90 gp for a one-handed weapon, −1 damage', () => {
    const sword = longsword({ material: 'silver' });
    expect(gearValue(sword, 'weapon')).toBe(105);
    expect(gearValue(longsword({ material: 'silver', handedness: 'two-handed' }), 'weapon')).toBe(195);
    const c = newCharacter();
    c.weapons = [longsword()];
    const plain = derive(c).weapons[c.weapons[0].id].damageBonus;
    c.weapons[0].material = 'silver';
    const d = derive(c).weapons[c.weapons[0].id];
    expect(d.damageBonus).toBe(plain - 1);
    expect(d.overcomes).toBe('silver');
  });

  it('turns a typed total back into the plain price, even for doubling materials', () => {
    expect(plainPrice(30, longsword({ material: 'cold-iron' }), 'weapon')).toBe(15);
    expect(plainPrice(700, breastplate({ material: 'dragonhide' }), 'armor')).toBe(200);
  });
});
