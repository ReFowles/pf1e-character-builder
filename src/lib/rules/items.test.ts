import { describe, expect, it } from 'vitest';
import { make } from '../model/defaults';
import type { Item } from '../model/types';
import { auraStrength, auraText, aurasBySchool } from './items';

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
