import { describe, expect, it } from 'vitest';
import { migrate, parseFcbNote, parseGp } from './migrate';
import { SCHEMA_VERSION } from './defaults';
import { normalize } from './normalize';
import { newCharacter } from './defaults';

describe('migrate v1 -> v2', () => {
  const v1 = {
    schemaVersion: 1,
    speeds: { base: 30, armored: 20, fly: 60, flyManeuverability: 'good', swim: 0, climb: 20, burrow: 0 },
    classes: [{ id: 'c', classSkills: ['knowledge:religion'] }],
    levels: [
      { id: 'a', classId: 'c', fcb: { kind: 'hp', note: '' } },
      { id: 'b', classId: 'c', fcb: { kind: 'other', note: '+ 1/3 Damage to Channel' } },
    ],
    items: [{ id: 'i', name: 'Rope', value: '10 sp' }],
    skills: [
      { id: 's1', skill: 'knowledge', subtype: 'arcana', ranks: 0 },
      { id: 's2', skill: 'knowledge', subtype: 'religion', ranks: 0 },
      { id: 's3', skill: 'knowledge', subtype: 'local', ranks: 2 },
      { id: 's4', skill: 'stealth', ranks: 0 },
    ],
  };

  it('converts speeds, fcbs, prices and prunes unused knowledges', () => {
    const c = normalize(v1);
    expect(c.schemaVersion).toBe(SCHEMA_VERSION);
    expect(c.speeds.other.map((s) => [s.mode, s.value, s.maneuverability])).toEqual([
      ['fly', 60, 'good'],
      ['climb', 20, ''],
    ]);
    expect(c.levels[1].fcb).toEqual({ kind: 'other', amount: '1/3', label: 'Damage to Channel' });
    expect(c.items[0].price).toBe(1);
    expect(c.skills.map((s) => s.subtype ?? s.skill)).toEqual(['religion', 'local', 'stealth']);
  });

  it('parses prices and notes', () => {
    expect(parseGp('1,200 gp')).toBe(1200);
    expect(parseGp('3 pp')).toBe(30);
    expect(parseGp('')).toBe(0);
    expect(parseFcbNote('+1 rage power')).toEqual({ amount: '1', label: 'rage power' });
    expect(parseFcbNote('extra spell known')).toEqual({ amount: '1', label: 'extra spell known' });
  });
});

describe('migrate v2 -> v3', () => {
  it('moves magic items into equipped gear, seeds favorite order, flags cleric domains', () => {
    const c = normalize({
      schemaVersion: 2,
      items: [{ id: 'i1', name: 'Rope' }],
      magicItems: [{ id: 'm1', name: 'Cloak of Resistance +1', slot: 'shoulders', weight: 1, price: 1000 }],
      skills: [
        { id: 'a', skill: 'climb', favorite: false },
        { id: 'b', skill: 'stealth', favorite: true },
      ],
      spellcasting: [{ id: 'b1', table: 'cleric' }, { id: 'b2', table: 'wizard' }],
    });
    expect(c.items.map((i) => [i.name, i.equipped, i.slot])).toEqual([
      ['Rope', false, ''],
      ['Cloak of Resistance +1', true, 'shoulders'],
    ]);
    expect(c.items[1].price).toBe(1000);
    expect((c as unknown as Record<string, unknown>).magicItems).toBeUndefined();
    expect(c.favoriteOrder).toEqual(['b']);
    expect(c.spellcasting.map((b) => b.domainSlot)).toEqual([true, false]);
  });
});

describe('migrate v5 -> v6', () => {
  it('renames the combat tab toggle to core', () => {
    const c = normalize({ schemaVersion: 5, ui: { sections: { 'tab:combat': { hidden: false, collapsed: false, printHidden: true } } } });
    expect(c.ui.sections['tab:core'].printHidden).toBe(true);
    expect(c.ui.sections['tab:combat']).toBeUndefined();
  });
});

describe('migrate v4 -> v5', () => {
  it('gives classless spell blocks a base caster level', () => {
    const c = normalize({
      schemaVersion: 4,
      spellcasting: [
        { id: 'a', classId: null, casterLevelMisc: 5 },
        { id: 'b', classId: 'k1', casterLevelMisc: 1 },
      ],
    });
    expect(c.spellcasting.map((b) => [b.casterLevel, b.casterLevelMisc])).toEqual([
      [5, 0],
      [0, 1],
    ]);
    expect(c.companions).toEqual([]);
    expect(c.companionTab).toBe(false);
  });
});

describe('migrate v3 -> v4', () => {
  it('turns tier misc into paragon and splits spell section toggles per block', () => {
    const c = normalize({
      schemaVersion: 3,
      mythic: { enabled: true, tier: 2, tierMisc: 2 },
      spellcasting: [{ id: 'b1' }, { id: 'b2' }],
      ui: { sections: { spellcasting: { hidden: false, collapsed: true, printHidden: true } } },
    });
    expect(c.mythic.paragon).toBe(true);
    expect(c.mythic.surgeUpgrades).toBe(0);
    expect((c.mythic as unknown as Record<string, unknown>).tierMisc).toBeUndefined();
    expect(c.ui.sections['spells-b1']).toEqual({ hidden: false, collapsed: true, printHidden: true });
    expect(c.ui.sections['spells-b2'].printHidden).toBe(true);
    expect(c.ui.sections.spellcasting).toBeUndefined();
  });

  it('favorites Perception on new characters', () => {
    const c = newCharacter();
    const perception = c.skills.find((s) => s.skill === 'perception')!;
    expect(perception.favorite).toBe(true);
    expect(c.favoriteOrder).toEqual([perception.id]);
  });
});

describe('migrate v6 -> v7', () => {
  it('joins resistance names and amounts into one chip text', () => {
    const c = normalize({
      schemaVersion: 6,
      resistances: [
        { id: 'a', name: 'fire', value: '10' },
        { id: 'b', name: 'poison', value: '' },
      ],
    });
    expect(c.schemaVersion).toBe(SCHEMA_VERSION);
    expect(c.resistances.map((r) => r.name)).toEqual(['fire 10', 'poison']);
    expect('value' in c.resistances[0]).toBe(false);
  });

  it('wraps the favored class id and turns always-on feat macros into feats and bonus rows', () => {
    const c = normalize({
      schemaVersion: 6,
      favoredClassId: 'c1',
      feats: [{ id: 'f1', name: 'Toughness', level: 1, source: 'Level', type: '', description: '' }],
      macros: [
        { id: 'm1', name: 'Improved Initiative', category: 'feat', libraryId: 'improved-initiative', active: true, effects: [], notes: '' },
        { id: 'm2', name: 'Toughness', category: 'feat', active: true, effects: [{ id: 'e', key: 'hp.max', value: 'max(3, @level)', type: 'untyped' }], notes: '' },
        { id: 'm3', name: 'Power Attack', category: 'feat', libraryId: 'power-attack', active: true, effects: [], notes: '' },
      ],
    });
    expect(c.favoredClassIds).toEqual(['c1']);
    expect(c.macros.map((m) => m.name)).toEqual(['Power Attack']);
    expect(c.feats.map((f) => f.name)).toEqual(['Toughness', 'Improved Initiative']);
    expect(c.bonuses.map((b) => [b.key, b.value, b.source])).toEqual([['init', 4, 'Improved Initiative']]);
    expect(normalize({ schemaVersion: 6, favoredClassId: null }).favoredClassIds).toEqual([]);
  });
});

describe('migrate v7 -> v8', () => {
  it('splits weapon critical text into a threat range and a multiplier', () => {
    const c = normalize({
      schemaVersion: 7,
      weapons: [
        { id: 'a', name: 'Scimitar', crit: '18-20/×2' },
        { id: 'b', name: 'Longsword', crit: '20/×2' },
        { id: 'c', name: 'Longbow', crit: '×3' },
      ],
    });
    expect(c.schemaVersion).toBe(SCHEMA_VERSION);
    expect(c.weapons.map((w) => [w.critRange, w.crit])).toEqual([
      [18, '×2'],
      [20, '×2'],
      [20, '×3'],
    ]);
    expect(c.critMode).toBe('total');
  });
});

describe('migrate v8 -> v9', () => {
  it('shows the Spells tab only for characters that already cast', () => {
    expect(normalize({ schemaVersion: 8, spellcasting: [{ id: 'b', table: 'wizard' }] }).spellsTab).toBe(true);
    expect(normalize({ schemaVersion: 8 }).spellsTab).toBe(false);
  });
});

describe('migrate v9 -> v10', () => {
  it('turns ammo text into rows and resources from uses left into uses spent', () => {
    const c = normalize({
      schemaVersion: 9,
      abilities: { wis: { base: 16 } },
      weapons: [
        { id: 'a', name: 'Longbow', ammo: '20 arrows' },
        { id: 'b', name: 'Sword', ammo: '' },
      ],
      resources: [
        { id: 'r1', name: 'Grit', max: 3, maxExpr: '', current: 1 },
        { id: 'r2', name: 'Ki', max: 0, maxExpr: '@wis.mod', current: 2 },
      ],
    });
    // The typed text became a row, and (schema 20) that row an ammunition item in Equipment the bow links to.
    const arrows = c.items.find((it) => it.id === c.weapons[0].ammoIds[0]);
    expect([arrows?.name, arrows?.quantity, arrows?.ammo]).toEqual(['20 arrows', 0, { masterwork: false, enhancement: 0, material: '', specials: [] }]);
    expect(c.weapons[1].ammoIds).toEqual([]);
    expect(c.resources.map((r) => r.used)).toEqual([2, 1]);
    expect(c.resources.some((r) => 'legacyCurrent' in r || 'current' in r)).toBe(false);
    expect(c.concealment).toBe(0);
    expect(c.ui.textSizes).toEqual({});
  });
});

describe('migrate v10 -> v11', () => {
  it('takes the enhancement cost back out of prices typed in full', () => {
    const c = normalize({
      schemaVersion: 10,
      weapons: [
        { id: 'w1', name: '+1 longsword', enhancement: 1, price: 2315 },
        { id: 'w2', name: '+1 dagger', enhancement: 1, price: 2 },
        { id: 'w3', name: 'Dagger', enhancement: 0, price: 2 },
      ],
      armor: [{ id: 'a1', name: '+1 chain shirt', kind: 'armor', enhancement: 1, price: 1250 }],
    });
    expect(c.weapons.map((w) => w.price)).toEqual([15, 2, 2]);
    expect(c.armor[0].price).toBe(100);
  });
});

describe('migrate v13 -> v14', () => {
  it('turns sense text into a name and a range', () => {
    const c = normalize({ schemaVersion: 13, senses: ['Darkvision 60 ft', 'Low-light vision', 'Blindsense 30 feet'] });
    expect(c.senses.map((s) => [s.name, s.range])).toEqual([['Darkvision', 60], ['Low-light vision', 0], ['Blindsense', 30]]);
  });
});

describe('migrate v14 -> v15', () => {
  it('keeps hero points on for characters saved with them, and off for new ones', () => {
    expect(normalize({ schemaVersion: 14, heroPoints: 2 }).heroPointsRule).toBe(true);
    expect(newCharacter().heroPointsRule).toBe(false);
  });
});

describe('schema 17 → 18', () => {
  it('marks hand-typed unarmed strike rows as unarmed, keeping typed dice', () => {
    const out = migrate({ schemaVersion: 17, weapons: [{ name: 'Unarmed Strike', damage: '1d6' }, { name: 'Longsword' }] });
    expect(out.weapons[0]).toMatchObject({ unarmed: true, flurry: true, damage: '1d6' });
    expect(out.weapons[1].unarmed).toBeUndefined();
  });
});

describe('schema 18 → 19', () => {
  it('gives saved Haste and Rapid Shot macros their extra attack once', () => {
    const macro = (libraryId: string, effects: object[] = []) => ({ id: libraryId, name: libraryId, libraryId, effects });
    const out = migrate({ schemaVersion: 18, macros: [macro('haste'), macro('rapid-shot'), macro('bless'), macro('haste', [{ key: 'attack.extra' }])] });
    expect(out.macros[0].effects).toMatchObject([{ key: 'attack.extra', value: '1' }]);
    expect(out.macros[1].effects).toMatchObject([{ key: 'attack.extra.ranged' }]);
    expect(out.macros[2].effects).toEqual([]);
    expect(out.macros[3].effects).toHaveLength(1);
  });
});

describe('schema 19 → 20', () => {
  it('moves each weapon\'s ammunition into Equipment and links the weapon to it', () => {
    const c = normalize({
      schemaVersion: 19,
      items: [{ id: 'rope', name: 'Rope' }],
      weapons: [
        { id: 'bow', name: 'Longbow', notCarried: true, ammo: [{ id: 'a1', name: 'Cold iron arrows', count: 12, price: 0.05, weight: 0.15, masterwork: false, enhancement: 1, material: 'cold-iron' }] },
        { id: 'sword', name: 'Longsword', ammo: [] },
      ],
    });
    expect(c.schemaVersion).toBe(SCHEMA_VERSION);
    expect(c.weapons[0].ammoIds).toEqual(['a1']);
    expect('ammo' in c.weapons[0]).toBe(false);
    expect(c.weapons[1].ammoIds).toEqual([]);
    expect(c.weapons[0].specials).toEqual([]);
    const arrows = c.items.find((it) => it.id === 'a1')!;
    expect(arrows).toMatchObject({ name: 'Cold iron arrows', quantity: 12, price: 0.05, weight: 0.15, notCarried: true, containerId: null, ammo: { enhancement: 1, material: 'cold-iron', specials: [] } });
    expect(c.items[0].ammo).toBeNull();
  });
});

describe('schema 20 → 21', () => {
  it('gives composite bows their Strength rating from the name, keeping a price that already included it', () => {
    const out = migrate({
      schemaVersion: 20,
      weapons: [
        { name: 'Composite longbow (+2)', price: 300 },
        { name: 'Composite longbow (+2)', price: 100 },
        { name: 'Longsword', price: 15 },
      ],
    });
    expect(out.weapons.map((w: { strRating: number | null; price: number }) => [w.strRating, w.price])).toEqual([[2, 100], [2, 100], [null, 15]]);
  });
});
