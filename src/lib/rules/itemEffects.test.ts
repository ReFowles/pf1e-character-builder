import { describe, expect, it } from 'vitest';
import { make, newCharacter } from '../model/defaults';
import { normalize } from '../model/normalize';
import { derive } from './derive';
import { effectLabel, presetEffects } from './itemEffects';

describe('item effect presets', () => {
  it('fills in the fixed bonus of known permanent items', () => {
    expect(presetEffects('Belt of Giant Strength +4')).toEqual([{ key: 'ability.str', value: 4, type: 'enhancement' }]);
    expect(presetEffects('Belt of Physical Might +2 (Dex & Con)').map((e) => e.key)).toEqual(['ability.dex', 'ability.con']);
    expect(presetEffects('Headband of Mental Superiority +6').map((e) => e.key)).toEqual(['ability.int', 'ability.wis', 'ability.cha']);
    expect(presetEffects('Cloak of Resistance +3')).toEqual([{ key: 'save', value: 3, type: 'resistance' }]);
    expect(presetEffects('Ring of Protection +1')).toEqual([{ key: 'ac', value: 1, type: 'deflection' }]);
    expect(presetEffects('Amulet of Natural Armor +2')).toEqual([{ key: 'ac.natural', value: 2, type: 'enhancement' }]);
    expect(presetEffects('Bracers of Armor +5')).toEqual([{ key: 'ac.armor', value: 5, type: 'armor' }]);
  });

  it('leaves everything else alone', () => {
    expect(presetEffects('Ring of Protection')).toEqual([]);
    expect(presetEffects('Boots of Speed')).toEqual([]);
    expect(presetEffects('Ring of Feather Falling')).toEqual([]);
  });

  it('labels effects briefly', () => {
    expect(effectLabel({ key: 'ability.str', value: 4, type: 'enhancement' })).toBe('+4 enhancement STR');
    expect(effectLabel({ key: 'ac', value: 1, type: 'deflection' })).toBe('+1 deflection AC');
  });
});

describe('item effects in derive', () => {
  const belted = () => {
    const c = newCharacter();
    c.abilities.str.base = 14;
    c.items = [{ ...make.item(), name: 'Belt of Giant Strength +4', equipped: true, magic: true, effects: [{ id: 'e', key: 'ability.str', value: 4, type: 'enhancement' }] }];
    return c;
  };

  it('gives nothing while suppressed', () => {
    const c = belted();
    c.items[0].effects[0].suppressed = true;
    expect(derive(c).abilities.str.score).toBe(14);
    c.items[0].effects[0].suppressed = false;
    expect(derive(c).abilities.str.score).toBe(18);
  });

  it('applies while equipped and on the character', () => {
    const c = belted();
    expect(derive(c).abilities.str.score).toBe(18);
    c.items[0].equipped = false;
    expect(derive(c).abilities.str.score).toBe(14);
    c.items[0].equipped = true;
    c.items[0].notCarried = true;
    expect(derive(c).abilities.str.score).toBe(14);
  });

  it("doesn't stack with an enhancement already typed into the ability", () => {
    const c = belted();
    c.abilityColumns = ['enhancement'];
    c.abilities.str.extra.enhancement = 4;
    expect(derive(c).abilities.str.score).toBe(18);
  });

  it('ignores effects on items not marked magic', () => {
    const c = belted();
    c.items[0].magic = false;
    expect(derive(c).abilities.str.score).toBe(14);
  });

  it('marks saved items with a slot or effects as magic', () => {
    const c = normalize({ schemaVersion: 12, items: [{ id: 'a', name: 'Belt', slot: 'belt' }, { id: 'b', name: 'Rope' }] });
    expect(c.items.map((i) => i.magic)).toEqual([true, false]);
  });

  it('fills in effects for items saved before effects existed', () => {
    const c = normalize({ schemaVersion: 11, items: [{ id: 'r', name: 'Ring of Protection +2' }, { id: 'x', name: 'Rope' }] });
    expect(c.items[0].effects.map(({ key, value, type }) => ({ key, value, type }))).toEqual([{ key: 'ac', value: 2, type: 'deflection' }]);
    expect(c.items[1].effects).toEqual([]);
  });
});

describe('sourced bonuses', () => {
  it('lists worn item effects and active macro effects, not manual rows or off macros', () => {
    const c = newCharacter();
    c.items = [
      { ...make.item(), name: 'Ring of Protection +1', equipped: true, magic: true, effects: [{ id: 'a', key: 'ac', value: 1, type: 'deflection' }] },
      { ...make.item(), name: 'Cloak', equipped: false, magic: true, effects: [{ id: 'b', key: 'save', value: 1, type: 'resistance' }] },
    ];
    c.bonuses = [{ ...make.bonus(), key: 'ac', value: 2, type: 'dodge', source: 'Feat' }];
    c.macros = [
      { ...make.macro(), name: 'Shield of Faith', active: true, effects: [{ id: 'm', key: 'ac', value: '2', type: 'deflection' }] },
      { ...make.macro(), name: 'Bless', active: false, effects: [{ id: 'n', key: 'attack', value: '1', type: 'morale' }] },
    ];
    expect(derive(c).sourcedBonuses.map((b) => [b.source, b.origin, b.value])).toEqual([
      ['Ring of Protection +1', 'item', 1],
      ['Shield of Faith', 'macro', 2],
    ]);
  });
});
