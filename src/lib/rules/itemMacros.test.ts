import { describe, expect, it } from 'vitest';
import { make, newCharacter } from '../model/defaults';
import { derive } from './derive';
import { discardItem, macroAvailable, syncItemMacro } from './itemMacros';
import { sellItem } from './selling';

function bootsOfSpeed() {
  const c = newCharacter();
  const boots = {
    ...make.item(),
    name: 'Boots of Speed',
    magic: true,
    equipped: true,
    slot: 'feet' as const,
    price: 12000,
    effects: [
      { ...make.itemEffect(), key: 'ac', value: 1, type: 'dodge' as const, activated: true },
      { ...make.itemEffect(), key: 'save.ref', value: 1, type: 'dodge' as const, activated: true },
    ],
  };
  c.items.push(boots);
  const m = syncItemMacro(c, c.items[0])!;
  return { c, boots: c.items[0], m };
}

describe('activated item effects', () => {
  it('apply only while the linked macro is on and the item is worn', () => {
    const { c, boots, m } = bootsOfSpeed();
    const off = derive(c).ac.normal.total;
    expect(m.name).toBe('Boots of Speed');
    m.active = true;
    expect(derive(c).ac.normal.total).toBe(off + 1);
    boots.equipped = false;
    expect(macroAvailable(c, m)).toBe(false);
    expect(derive(c).ac.normal.total).toBe(off);
  });

  it('read their values from the item, so editing the item changes the macro', () => {
    const { c, boots, m } = bootsOfSpeed();
    m.active = true;
    const before = derive(c).ac.normal.total;
    boots.effects[0].value = 2;
    expect(derive(c).ac.normal.total).toBe(before + 1);
  });

  it('drop the macro when no switched effect is left, or the item leaves', () => {
    const { c, boots } = bootsOfSpeed();
    boots.effects.forEach((e) => (e.activated = false));
    syncItemMacro(c, boots);
    expect(c.macros).toEqual([]);
    boots.effects[0].activated = true;
    syncItemMacro(c, boots);
    expect(c.macros).toHaveLength(1);
    discardItem(c, boots);
    expect(c.macros).toEqual([]);
  });

  it('go when the item is sold', () => {
    const { c, boots } = bootsOfSpeed();
    sellItem(c, boots);
    expect(c.macros).toEqual([]);
  });
});
