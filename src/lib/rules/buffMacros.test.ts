import { describe, expect, it } from 'vitest';
import buffsJson from '../../../public/data/buffs.json';
import type { DbBuff } from '../db/types';
import { make, newCharacter } from '../model/defaults';
import { consumableSpell, findBuff, macroFromBuff, switchOnBuff } from './buffMacros';
import { derive } from './derive';

const buffs = buffsJson as unknown as DbBuff[];

describe('buff macros', () => {
  it('finds a buff from a spell or consumable name', () => {
    expect(consumableSpell("Potion of Bull's Strength")).toBe("Bull's Strength");
    expect(consumableSpell('Wand of Shield of Faith (CL 6)')).toBe('Shield of Faith');
    expect(findBuff(buffs, 'shield of faith')?.name).toBe('Shield of Faith');
    expect(findBuff(buffs, 'Fireball')).toBeUndefined();
  });

  it('copies effects, situational notes and what it cannot apply', () => {
    const bless = macroFromBuff(findBuff(buffs, 'Bless')!);
    expect(bless.category).toBe('spell');
    expect(bless.effects.map((e) => [e.key, e.value, e.type])).toEqual([['attack', '1', 'morale']]);
    expect(bless.situational.map((n) => n.key)).toEqual(['save']);
    const haste = macroFromBuff(findBuff(buffs, 'Haste')!);
    expect(haste.notes).toMatch(/Not applied: .*fly speed/);
  });

  it('applies a caster-level formula, or a fixed caster level from an item', () => {
    const c = newCharacter();
    const sof = findBuff(buffs, 'Shield of Faith')!;
    const wand = { ...make.item(), name: 'Wand of Shield of Faith (CL 6)', aura: { school: 'abjuration', cl: 6 } };
    const before = derive(c).ac.normal.total;
    const m = switchOnBuff(c, sof, wand);
    expect(m.effects[0].value).toBe('2 + min(3, floor(6 / 6))');
    expect(derive(c).ac.normal.total).toBe(before + 3);
    // Switching on again reuses the same macro.
    m.active = false;
    switchOnBuff(c, sof, wand);
    expect(c.macros).toHaveLength(1);
    expect(c.macros[0].active).toBe(true);
  });
});
