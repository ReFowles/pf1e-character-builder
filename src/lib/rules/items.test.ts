import { describe, expect, it } from 'vitest';
import { make, newCharacter } from '../model/defaults';
import type { Item } from '../model/types';
import { discardItem } from './itemMacros';
import { ammoFor, auraStrength, auraText, aurasBySchool, unitValue, unitWeight } from './items';

const item = (name: string, extra: Partial<Item> = {}): Item => ({ ...make.item(), name, ...extra });

describe('auras', () => {
  it('reads strength from caster level', () => {
    expect([0, 1, 5, 6, 11, 12, 20, 21].map(auraStrength)).toEqual([null, 'faint', 'faint', 'moderate', 'moderate', 'strong', 'strong', 'overwhelming']);
  });

  it('describes an aura', () => {
    expect(auraText({ school: 'transmutation', cl: 8 })).toBe('moderate transmutation, CL 8');
    expect(auraText({ school: 'abjuration', cl: 0 })).toBe('abjuration');
    expect(auraText({ school: '', cl: 3 })).toBe('faint, CL 3');
    expect(auraText({ school: '', cl: 0 })).toBe('');
  });

  it('groups magic items on the character by school, unknown last', () => {
    const away = item('Chest', { isContainer: true, notCarried: true });
    const items = [
      item('Belt', { magic: true, aura: { school: 'transmutation', cl: 8 } }),
      item('Cloak', { magic: true, aura: { school: 'Abjuration', cl: 5 } }),
      item('Odd stone', { magic: true }),
      item('Rope'),
      item('Ring at home', { magic: true, aura: { school: 'abjuration', cl: 5 }, containerId: away.id }),
      away,
    ];
    expect(aurasBySchool(items).map((g) => [g.school, g.items.map((i) => i.name)])).toEqual([
      ['abjuration', ['Cloak']],
      ['transmutation', ['Belt']],
      ['', ['Odd stone']],
    ]);
  });
});

describe('ammunition', () => {
  it('is shared by the weapons linked to it, and leaves them when it is discarded', () => {
    const c = newCharacter();
    const arrows = { ...make.ammoItem('Arrows'), quantity: 20 };
    const rope = { ...make.item(), name: 'Rope' };
    c.items.push(arrows, rope);
    const longbow = { ...make.weapon(), name: 'Longbow', ammoIds: [arrows.id] };
    // A link to something that isn't ammunition, or is gone, is skipped.
    const shortbow = { ...make.weapon(), name: 'Shortbow', ammoIds: [rope.id, arrows.id, 'gone'] };
    c.weapons.push(longbow, shortbow);
    expect(ammoFor(c.items, longbow)).toEqual([arrows]);
    expect(ammoFor(c.items, shortbow)).toEqual([arrows]);
    ammoFor(c.items, longbow)[0].quantity -= 1;
    expect(ammoFor(c.items, shortbow)[0].quantity).toBe(19);
    discardItem(c, c.items[0]);
    expect(c.weapons.map((w) => w.ammoIds.includes(arrows.id))).toEqual([false, false]);
  });

  it('weighs and is worth what its material and enhancement make it', () => {
    const arrows = { ...make.ammoItem('Arrows'), price: 0.05, weight: 0.15, ammo: { ...make.ammo(), material: 'mithral' as const } };
    expect(unitWeight(arrows)).toBeCloseTo(0.075);
    expect(unitValue({ ...arrows, ammo: { ...make.ammo(), enhancement: 2 } })).toBeCloseTo(0.05 + 6 + 160);
    expect(unitValue({ ...make.item(), price: 12 })).toBe(12);
  });
});
