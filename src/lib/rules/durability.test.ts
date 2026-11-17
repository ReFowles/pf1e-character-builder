import { describe, expect, it } from 'vitest';
import { make, newCharacter } from '../model/defaults';
import type { ArmorPiece, Weapon } from '../model/types';
import { derive } from './derive';
import { armorDurability, weaponDurability } from './durability';

const weapon = (extra: Partial<Weapon>): Weapon => ({ ...make.weapon(), ...extra });
const armor = (extra: Partial<ArmorPiece>): ArmorPiece => ({ ...make.armor(), ...extra });

describe('hardness and hit points (SRD table)', () => {
  it('reads weapons by construction and size', () => {
    expect(weaponDurability(weapon({ name: 'Dagger', handedness: 'light' }))).toMatchObject({ hardness: 10, hp: 2 });
    expect(weaponDurability(weapon({ name: 'Longsword', handedness: 'one-handed' }))).toMatchObject({ hardness: 10, hp: 5 });
    expect(weaponDurability(weapon({ name: 'Greatsword', damageMultiplier: 1.5 }))).toMatchObject({ hardness: 10, hp: 10 });
    expect(weaponDurability(weapon({ name: 'Heavy mace', handedness: 'one-handed' }))).toMatchObject({ hardness: 10, hp: 20 });
    expect(weaponDurability(weapon({ name: 'Quarterstaff', handedness: 'two-handed' }))).toMatchObject({ hardness: 5, hp: 10 });
    expect(weaponDurability(weapon({ name: 'Longbow', kind: 'ranged' }))).toMatchObject({ hardness: 5, hp: 5 });
    expect(weaponDurability(weapon({ name: 'Unarmed strike' }))).toBeNull();
  });

  it('adds +2 hardness and +10 hp per point of enhancement, and follows the material', () => {
    expect(weaponDurability(weapon({ name: 'Longsword', handedness: 'one-handed', enhancement: 2 }))).toMatchObject({ hardness: 14, hp: 25 });
    // Adamantine: hardness 20 and a third more hit points.
    expect(weaponDurability(weapon({ name: 'Greatsword', handedness: 'two-handed', material: 'adamantine' }))).toMatchObject({ hardness: 20, hp: 13 });
    expect(weaponDurability(weapon({ name: 'Longsword', handedness: 'one-handed', hardness: 7, hp: 9 }))).toMatchObject({ hardness: 7, hp: 9 });
  });

  it('reads armor as its bonus × 5, and shields by type', () => {
    expect(armorDurability(armor({ name: 'Breastplate', acBonus: 6 }))).toMatchObject({ hardness: 10, hp: 30 });
    expect(armorDurability(armor({ name: 'Leather armor', acBonus: 2 }))).toMatchObject({ hardness: 2, hp: 10 });
    expect(armorDurability(armor({ name: 'Heavy steel shield', kind: 'shield', category: 'heavy shield' }))).toMatchObject({ hardness: 10, hp: 20 });
    expect(armorDurability(armor({ name: 'Heavy wooden shield', kind: 'shield', category: 'heavy shield' }))).toMatchObject({ hardness: 5, hp: 15 });
    expect(armorDurability(armor({ name: 'Mithral breastplate', acBonus: 6, material: 'mithral' }))).toMatchObject({ hardness: 15, hp: 30 });
  });
});

describe('broken', () => {
  it('starts at half its hit points', () => {
    expect(weaponDurability(weapon({ name: 'Longsword', handedness: 'one-handed', hpDamage: 2 }))!.broken).toBe(false);
    expect(weaponDurability(weapon({ name: 'Longsword', handedness: 'one-handed', hpDamage: 3 }))!.broken).toBe(true);
  });

  it('weapons: −2 attack and damage, threat on a 20 only, ×2', () => {
    const c = newCharacter();
    c.weapons = [weapon({ name: 'Longsword', handedness: 'one-handed', critRange: 19, crit: '×3' })];
    const fine = derive(c).weapons[c.weapons[0].id];
    c.weapons[0].hpDamage = 3;
    const broken = derive(c).weapons[c.weapons[0].id];
    expect(broken.attacks[0]).toBe(fine.attacks[0] - 2);
    expect(broken.damageBonus).toBe(fine.damageBonus - 2);
    expect([broken.critRange, broken.crit]).toEqual([20, '×2']);
  });

  it('armor: half the AC bonus, twice the check penalty', () => {
    const c = newCharacter();
    c.armor = [armor({ name: 'Breastplate', acBonus: 6, enhancement: 1, checkPenalty: -4, maxDex: 3, category: 'medium' })];
    const fine = derive(c);
    c.armor[0].hpDamage = 20;
    const broken = derive(c);
    // 6 + 1 → 3 + 0.
    expect(fine.ac.normal.total - broken.ac.normal.total).toBe(4);
    expect(broken.armor[c.armor[0].id].checkPenalty).toBe(2 * fine.armor[c.armor[0].id].checkPenalty);
  });
});
