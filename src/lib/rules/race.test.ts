import { describe, expect, it } from 'vitest';
import racesJson from '../../../public/data/races.json';
import type { DbRace } from '../db/types';
import { make, newCharacter } from '../model/defaults';
import { derive } from './derive';
import { parseSpellLikes } from './spellLikes';
import { PICK_ONE_RACES, addRacialTrait, applyRace, dropAlternate, isAppliedTrait, isSpecialAbilityTrait, raceSpecialAbility, raceTrait, removeRacialTrait, replacedTraits, takeAlternate, takenAlternates, usesPerDay } from './race';

const races = racesJson as unknown as DbRace[];
const race = (name: string) => races.find((r) => r.name === name)!;

describe('race data', () => {
  it('lists the pick-one races the data marks flexible', () => {
    expect(races.filter((r) => r.flexible).map((r) => r.name).sort()).toEqual([...PICK_ONE_RACES].sort());
  });
});

describe('applyRace', () => {
  it('copies ability modifiers, size, speed and languages', () => {
    const c = newCharacter();
    c.abilities.con.base = 12;
    applyRace(c, race('Dwarf'));
    expect([c.abilities.con.racial, c.abilities.wis.racial, c.abilities.cha.racial, c.abilities.str.racial]).toEqual([2, 2, -2, 0]);
    expect(c.info.race).toBe('Dwarf');
    expect(c.speeds.base).toBe(20);
    expect(c.info.languages).toEqual(expect.arrayContaining(['Common', 'Dwarven']));
    expect(derive(c).abilities.con.score).toBe(14);
  });

  it('gives a pick-one race its +2 where chosen, and nothing until then', () => {
    const c = newCharacter();
    applyRace(c, race('Human'));
    expect(Object.values(c.abilities).every((a) => a.racial === 0)).toBe(true);
    applyRace(c, race('Human'), 'str');
    expect(c.abilities.str.racial).toBe(2);
  });

  it('replaces the previous race rather than piling up', () => {
    const c = newCharacter();
    c.info.languages = ['common'];
    applyRace(c, race('Halfling'));
    expect(c.info.size).toBe('small');
    expect(c.bonuses.filter((b) => b.source === 'Halfling').length).toBeGreaterThan(0);
    c.bonuses.push({ ...make.bonus(), key: 'save', value: 1, type: 'luck', source: 'Halfling' });
    applyRace(c, race('Elf'));
    expect(c.info.size).toBe('medium');
    expect(c.abilities.str.racial).toBe(0);
    // Halfling racial rows go; rows of other types the player added stay.
    expect(c.bonuses.map((b) => [b.source, b.type])).toEqual(expect.arrayContaining([['Halfling', 'luck']]));
    expect(c.bonuses.some((b) => b.source === 'Halfling' && b.type === 'racial')).toBe(false);
    expect(c.info.languages.filter((l) => l.toLowerCase() === 'common')).toHaveLength(1);
  });

  it('adds senses, and drops the previous race\'s when switching', () => {
    const c = newCharacter();
    const senses = () => c.senses.map((s) => [s.name, s.range]);
    c.senses = [make.sense('Scent')];
    applyRace(c, race('Dwarf'));
    expect(senses()).toEqual([['Scent', 0], ['Darkvision', 60]]);
    applyRace(c, race('Elf'), null, race('Dwarf'));
    expect(senses()).toEqual([['Scent', 0], ['Low-Light Vision', 0]]);
    applyRace(c, race('Elf'), null, race('Elf'));
    expect(senses()).toEqual([['Scent', 0], ['Low-Light Vision', 0]]);
  });

  it('adds swim speeds and natural armor', () => {
    const c = newCharacter();
    applyRace(c, race('Sahuagin'));
    expect(c.naturalArmor).toBe(3);
    expect(c.speeds.other.find((s) => s.mode === 'swim')?.value).toBe(60);
  });
});

describe('race traits', () => {
  it('sorts traits into applied, special abilities and plain traits', () => {
    const aasimar = race('Aasimar');
    expect(aasimar.traits.filter(isAppliedTrait).map((t) => t.name)).toEqual(['Ability Score Modifiers', 'Type', 'Size', 'Base Speed', 'Languages']);
    const sla = aasimar.traits.find(isSpecialAbilityTrait)!;
    expect(sla.name).toMatch(/Spell-Like/);
    expect(raceSpecialAbility(sla, 'Aasimar').uses.map((u) => [u.max, u.per])).toEqual([[1, 'day']]);
  });

  it('reads uses per day', () => {
    expect(usesPerDay('can cast daylight once per day as a spell-like ability')).toBe(1);
    expect(usesPerDay('3/day—dancing lights')).toBe(3);
    expect(usesPerDay('a +2 racial bonus on Stealth checks')).toBe(0);
  });
});

describe('alternate racial traits', () => {
  const alt = (r: string, name: string) => race(r).alternates!.find((a) => a.name === name)!;

  it('names the standard traits each alternate replaces', () => {
    expect(alt('Elf', 'Behind the Veil').replaces).toEqual(['Low-Light Vision']);
    // "Darkvision" in the book means the drow's Superior Darkvision.
    expect(race('Drow').alternates!.some((a) => a.replaces.includes('Superior Darkvision'))).toBe(true);
    for (const r of races) for (const a of r.alternates ?? []) expect(r.traits.some((t) => t.name === a.name)).toBe(false);
  });

  it('ties racial bonuses to the trait that grants them', () => {
    expect(race('Elf').bonuses.find((b) => b.key === 'skill.perception')?.trait).toBe('Keen Senses');
  });

  it('takes an alternate in place of what it replaces, and drops it again', () => {
    const c = newCharacter();
    const elf = race('Elf');
    c.traits.push(raceTrait(elf.traits.find((t) => t.name === 'Low-Light Vision')!));
    const a = alt('Elf', 'Behind the Veil');
    expect(takeAlternate(c, elf, a)).toEqual(['Low-Light Vision']);
    expect(c.traits.filter((t) => t.kind === 'racial').map((t) => t.name)).toEqual(['Behind the Veil']);
    expect(takenAlternates(c, elf)).toEqual([a]);
    dropAlternate(c, 'Elf', a);
    expect(takenAlternates(c, elf)).toEqual([]);
  });

  it('leaves out the bonuses and senses of replaced traits when applying', () => {
    const c = newCharacter();
    const elf = race('Elf');
    applyRace(c, elf);
    expect(c.senses.map((s) => s.name)).toEqual(['Low-Light Vision']);
    expect(c.bonuses.some((b) => b.key === 'skill.perception')).toBe(true);
    applyRace(c, elf, null, elf, replacedTraits([alt('Elf', 'Behind the Veil')]));
    expect(c.senses).toEqual([]);
    expect(c.bonuses.some((b) => b.key === 'skill.perception')).toBe(true);
    applyRace(c, elf, null, elf, new Set(['Keen Senses']));
    expect(c.bonuses.some((b) => b.key === 'skill.perception')).toBe(false);
    const dwarf = race('Dwarf');
    applyRace(c, dwarf, null, elf, new Set(['Darkvision']));
    expect(c.senses).toEqual([]);
  });
});

describe('spell-like racial traits', () => {
  const trait = (r: string, name: string) => race(r).traits.find((t) => t.name === name)!;
  const spells = (c: ReturnType<typeof newCharacter>) => c.specialAbilities.map((x) => [x.name, x.uses.map((u) => u.max)]);

  it('lists each spell, with how often it can be cast', () => {
    const drow = trait('Drow', 'Spell-Like Abilities (Su)');
    expect(drow.spells!.map((s) => [s.name, s.mode, s.perDay])).toEqual([['Dancing Lights', 'day', 1], ['Darkness', 'day', 1], ['Faerie Fire', 'day', 1]]);
    const noble = trait('Drow Noble', 'Spell-Like Abilities (Su)').spells!;
    expect(noble.filter((s) => s.mode === 'at will')).toHaveLength(5);
    expect(noble.find((s) => s.name === 'Detect Magic')?.mode).toBe('constant');
    expect(trait('Dhampir', 'Spell-Like Abilities (Su)').spells).toEqual([{ name: 'Detect Undead', mode: 'day', perDay: 3 }]);
  });

  it('drops text that only looks like a spell list', () => {
    const known = (n: string) => (['daylight', 'darkness'].includes(n.toLowerCase()) ? n : undefined);
    expect(parseSpellLikes({ name: 'Tail', text: 'An imp can use her tail once per day as a spell-like ability.' }, known)).toEqual([]);
    expect(parseSpellLikes({ name: 'Magic', text: 'Aasimars can use Daylight once per day as a spell-like ability.' }, known)).toEqual([{ name: 'Daylight', mode: 'day', perDay: 1 }]);
  });

  it('puts the trait in Traits and each spell in Special Abilities', () => {
    const c = newCharacter();
    addRacialTrait(c, 'Drow', trait('Drow', 'Spell-Like Abilities (Su)'));
    expect(c.traits.filter((t) => t.kind === 'racial').map((t) => t.name)).toEqual(['Spell-Like Abilities (Su)']);
    expect(spells(c)).toEqual([['Dancing Lights', [1]], ['Darkness', [1]], ['Faerie Fire', [1]]]);
    expect(c.specialAbilities.every((x) => x.source === 'Drow')).toBe(true);
    // Adding again changes nothing.
    addRacialTrait(c, 'Drow', trait('Drow', 'Spell-Like Abilities (Su)'));
    expect(c.specialAbilities).toHaveLength(3);
    removeRacialTrait(c, 'Drow', trait('Drow', 'Spell-Like Abilities (Su)'));
    expect(c.specialAbilities).toEqual([]);
    expect(c.traits.some((t) => t.kind === 'racial')).toBe(false);
  });

  it('gives at-will and constant spells no use counters', () => {
    const c = newCharacter();
    addRacialTrait(c, 'Drow Noble', trait('Drow Noble', 'Spell-Like Abilities (Su)'));
    expect(c.specialAbilities.find((x) => x.name === 'Levitate')!.uses).toEqual([]);
    expect(c.specialAbilities.find((x) => x.name === 'Suggestion')!.uses.map((u) => u.max)).toEqual([1]);
  });

  it('keeps one Special Ability for a limited-use power that is not a spell, and a trait entry too', () => {
    const c = newCharacter();
    const surge = trait('Android', 'Nanite Surge');
    addRacialTrait(c, 'Android', surge);
    expect(c.traits.filter((t) => t.kind === 'racial').map((t) => t.name)).toEqual(['Nanite Surge']);
    expect(spells(c)).toEqual([['Nanite Surge', [1]]]);
  });

  it('removes a replaced trait\'s spells when an alternate takes its place', () => {
    const c = newCharacter();
    const gnome = race('Gnome');
    addRacialTrait(c, 'Gnome', gnome.traits.find((t) => t.name === 'Gnome Magic')!);
    expect(c.specialAbilities.length).toBeGreaterThan(0);
    const alt = gnome.alternates!.find((a) => a.replaces.includes('Gnome Magic') && !a.spells && !usesPerDay(a.text))!;
    takeAlternate(c, gnome, alt);
    expect(c.specialAbilities).toEqual([]);
    expect(c.traits.filter((t) => t.kind === 'racial').map((t) => t.name)).toEqual([alt.name]);
  });
});

describe('racial situational notes', () => {
  const notes = (c: ReturnType<typeof newCharacter>) => c.situational.map((n) => [n.key, n.text, n.source]);

  it('copies a race\'s notes and keeps them out of the totals', () => {
    const c = newCharacter();
    const before = derive(c);
    applyRace(c, race('Dwarf'));
    expect(notes(c)).toContainEqual(['ac', '+4 Dodge vs Giants', 'Dwarf']);
    expect(notes(c)).toContainEqual(['cmd', '+4 Racial vs Bull Rush and Trip while on ground', 'Dwarf']);
    const d = derive(c);
    expect(d.ac.normal.total).toBe(before.ac.normal.total);
    expect(d.notes.ac.map((n) => n.text)).toEqual(['+4 Dodge vs Giants']);
    expect(d.notes.saves.will.map((n) => n.text)).toContainEqual('+2 Racial vs Poisons, Spells and Spell-likes');
  });

  it('replaces the previous race\'s notes, keeps hand-entered ones and leaves out replaced traits', () => {
    const c = newCharacter();
    const dwarf = race('Dwarf');
    applyRace(c, dwarf);
    c.situational.push(make.situationalNote('save', '+2 vs fear', 'Bravery'));
    applyRace(c, race('Elf'), null, dwarf);
    expect(c.situational.some((n) => n.source === 'Dwarf')).toBe(false);
    expect(notes(c)).toContainEqual(['spell.pen', '+2 to overcome Spell Resistance', 'Elf']);
    expect(notes(c)).toContainEqual(['save', '+2 vs fear', 'Bravery']);
    applyRace(c, dwarf, null, race('Elf'), new Set(['Defensive Training']));
    expect(c.situational.some((n) => n.key === 'ac')).toBe(false);
  });
});
