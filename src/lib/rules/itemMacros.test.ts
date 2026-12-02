import { describe, expect, it } from 'vitest';
import { make, newCharacter } from '../model/defaults';
import { derive } from './derive';
import { abilityAvailable, addItemAbility, discardItem, macroAvailable, syncItemMacro } from './itemMacros';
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

  it('leave out a suppressed effect even while the macro is on', () => {
    const { c, boots, m } = bootsOfSpeed();
    const off = derive(c).ac.normal.total;
    m.active = true;
    boots.effects[0].suppressed = true;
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

describe('item-granted special abilities', () => {
  it('track the data’s uses and show only while the item is on you (worn, if slotted)', () => {
    const c = newCharacter();
    const bag = { ...make.item(), name: 'Bag of Tricks, Rust', magic: true, slot: 'slotless' as const };
    const ring = { ...make.item(), name: 'Ring of Feather Falling', magic: true, slot: 'ring' as const };
    c.items.push(bag, ring);
    const tricks = addItemAbility(c, c.items[0], { max: '10', per: 'week' });
    const fall = addItemAbility(c, c.items[1]);
    expect(tricks.uses.map((u) => [u.max, u.per])).toEqual([[10, 'week']]);
    expect(derive(c).uses[tricks.uses[0].id]).toBe(10);
    expect(abilityAvailable(c, tricks)).toBe(true);
    // A ring has a slot: only while worn.
    expect(abilityAvailable(c, fall)).toBe(false);
    c.items[1].equipped = true;
    expect(abilityAvailable(c, fall)).toBe(true);
    c.items[0].notCarried = true;
    expect(abilityAvailable(c, tricks)).toBe(false);
  });

  it('leave with the item', () => {
    const c = newCharacter();
    c.items.push({ ...make.item(), name: 'Bag of Tricks, Gray', price: 900 });
    addItemAbility(c, c.items[0], { max: '10', per: 'week' });
    c.specialAbilities.push({ ...make.specialAbility(), name: 'Rage' });
    sellItem(c, c.items[0]);
    expect(c.specialAbilities.map((a) => a.name)).toEqual(['Rage']);
  });
});

