import { describe, expect, it } from 'vitest';
import { make, newCharacter } from '../model/defaults';
import type { BabProgression, Character } from '../model/types';
import { derive } from './derive';
import { classUnarmedDice, ensureUnarmed, flurries, hasUnarmedSource, unarmedProgression, unarmedStrike } from './unarmed';

/** A character with `levels` in one class (by preset id), Str 10, and an unarmed strike row. */
function withClass(presetId: string, levels: number, bab: BabProgression = '3/4', archetypes: string[] = []): Character {
  const c = newCharacter();
  const k = { ...make.classDef(), name: presetId, presetId, bab, archetypes };
  c.classes = [k];
  c.levels = Array.from({ length: levels }, () => make.level(k.id));
  ensureUnarmed(c);
  return c;
}
const levelsOf = (c: Character) => derive(c).classLevels;

describe('unarmed strike damage', () => {
  it('follows the monk table', () => {
    expect([1, 3, 4, 7, 8, 11, 12, 15, 16, 19, 20].map(classUnarmedDice)).toEqual(
      ['1d6', '1d6', '1d8', '1d8', '1d10', '1d10', '2d6', '2d6', '2d8', '2d8', '2d10'],
    );
  });

  it('is 1d3 nonlethal untrained, lethal with Improved Unarmed Strike', () => {
    const c = newCharacter();
    expect(unarmedStrike(c, {})).toEqual({ dice: '1d3', lethal: false, source: 'Untrained' });
    c.feats.push({ ...make.feat(1), name: 'Improved Unarmed Strike' });
    expect(unarmedStrike(c, {})).toMatchObject({ dice: '1d3', lethal: true });
  });

  it('scales with the character size and with temporary size changes', () => {
    const c = withClass('monk', 4);
    c.info.size = 'small';
    const w = c.weapons[0];
    expect(derive(c).weapons[w.id]).toMatchObject({ baseDice: '1d6', damageDice: '1d6' });
    c.bonuses.push({ ...make.bonus(), key: 'size.steps', value: 1 });
    expect(derive(c).weapons[w.id].damageDice).toBe('1d8');
  });

  it('uses the best class without stacking, and typed dice override it', () => {
    const c = withClass('monk', 4);
    const b = { ...make.classDef(), name: 'Brawler', presetId: 'brawler', bab: 'full' as const };
    c.classes.push(b);
    c.levels.push(...Array.from({ length: 8 }, () => make.level(b.id)));
    expect(unarmedStrike(c, levelsOf(c))).toMatchObject({ dice: '1d10', source: 'Brawler 8' });
    c.weapons[0].damage = '1d4';
    expect(derive(c).weapons[c.weapons[0].id].damageDice).toBe('1d4');
  });
});

describe('flurries', () => {
  it('monk: two-weapon style at −2 with monk level as BAB', () => {
    const c = withClass('monk', 1);
    expect(flurries(c, levelsOf(c), 0)[0].attacks).toEqual([-1, -1]);
    const c8 = withClass('monk', 8);
    expect(flurries(c8, levelsOf(c8), 6)[0].attacks).toEqual([6, 6, 1, 1]);
    const c15 = withClass('monk', 15);
    expect(flurries(c15, levelsOf(c15), 11)[0].attacks).toEqual([13, 13, 8, 8, 3, 3]);
  });

  it('monk: other classes add their BAB on top of monk levels', () => {
    const c = withClass('monk', 4);
    const f = { ...make.classDef(), name: 'Fighter', bab: 'full' as const };
    c.classes.push(f);
    c.levels.push(make.level(f.id), make.level(f.id));
    // BAB 3 (monk 4) + 2 (fighter 2) = 5; flurry BAB 4 + 2 = 6.
    expect(flurries(c, levelsOf(c), 5)[0].attacks).toEqual([4, 4, -1]);
  });

  it('unchained monk: extra attacks at the highest bonus, no penalty', () => {
    const c = withClass('unchained-monk', 6, 'full');
    expect(flurries(c, levelsOf(c), 6)[0].attacks).toEqual([6, 6, 1]);
    const c11 = withClass('unchained-monk', 11, 'full');
    expect(flurries(c11, levelsOf(c11), 11)[0].attacks).toEqual([11, 11, 11, 6, 1]);
  });

  it('brawler: from 2nd level, two-weapon style at −2', () => {
    const c1 = withClass('brawler', 1, 'full');
    expect(flurries(c1, levelsOf(c1), 1)).toEqual([]);
    const c8 = withClass('brawler', 8, 'full');
    expect(flurries(c8, levelsOf(c8), 8)[0]).toMatchObject({ name: "Brawler's Flurry", attacks: [6, 6, 1, 1] });
  });

  it('adds the weapon modifiers to marked weapons only', () => {
    const c = withClass('monk', 1);
    c.abilities.str.base = 14;
    c.weapons.push({ ...make.weapon(), name: 'Longsword', damage: '1d8' });
    const d = derive(c);
    expect(d.weapons[c.weapons[0].id].flurries[0].attacks).toEqual([1, 1]);
    expect(d.weapons[c.weapons[1].id].flurries).toEqual([]);
  });
});

describe('unarmed sources', () => {
  it('come from monk and brawler classes and Improved Unarmed Strike', () => {
    expect(hasUnarmedSource(withClass('monk', 1))).toBe(true);
    expect(hasUnarmedSource(withClass('fighter', 1))).toBe(false);
    const c = withClass('fighter', 1);
    c.feats.push({ ...make.feat(1), name: 'Improved Unarmed Strike (bonus)' });
    expect(hasUnarmedSource(c)).toBe(true);
  });

  it('adds one row only', () => {
    const c = withClass('monk', 1);
    expect(ensureUnarmed(c)).toBe(false);
    expect(c.weapons.filter((w) => w.unarmed)).toHaveLength(1);
  });
});

describe('archetypes', () => {
  const prog = (presetId: string, archetype: string, n: number) => unarmedProgression({ name: '', presetId, archetypes: [archetype] }, n);
  const dice = (c: Character) => unarmedStrike(c, levelsOf(c)).dice;

  it('give other classes the monk table', () => {
    expect(dice(withClass('warpriest', 8, '3/4', ['Sacred Fist']))).toBe('1d10');
    expect(dice(withClass('magus', 4, '3/4', ['Esoteric']))).toBe('1d8');
    expect(dice(withClass('magus', 4, '3/4', ['Iron-Ring Striker']))).toBe('1d8');
    // Half paladin level, minimum 1.
    expect([1, 3, 8].map((n) => prog('paladin', 'Iroran Paladin', n)?.level)).toEqual([1, 1, 4]);
    // From 3rd level, bloodrager level − 2.
    expect([2, 3, 10].map((n) => prog('bloodrager', 'Bloody-Knuckled Rowdy', n)?.level)).toEqual([undefined, 1, 8]);
    expect(prog('fighter', 'Sacred Fist', 5)).toBeNull();
  });

  it('change or replace the monk and brawler progressions', () => {
    expect(prog('monk', 'Sohei', 12)?.level).toBe(3);
    expect([2, 9].map((n) => prog('monk', 'Water Dancer', n)?.level)).toEqual([1, 5]);
    expect(prog('monk', 'Menhir Guardian', 5)).toBeNull();
    expect(prog('brawler', 'Exemplar', 5)).toBeNull();
    expect(prog('brawler', 'Strangler', 5)).toBeNull();
  });

  it('softstrike monks hit harder when nonlethal', () => {
    const c = withClass('unchained-monk', 8, 'full', ['Softstrike Monk']);
    expect(unarmedStrike(c, levelsOf(c))).toMatchObject({ dice: '1d8', nonlethalDice: '2d6' });
    const top = withClass('monk', 20, '3/4', ['Softstrike Monk']);
    expect(unarmedStrike(top, levelsOf(top)).nonlethalDice).toBe('4d8');
  });

  it('stack only where the text says so', () => {
    // Brawling Blademaster samurai levels add to monk levels: 4 + 4 = 8.
    const c = withClass('monk', 4);
    const s = { ...make.classDef(), name: 'Samurai', presetId: 'samurai', bab: 'full' as const, archetypes: ['Brawling Blademaster'] };
    c.classes.push(s);
    c.levels.push(...Array.from({ length: 4 }, () => make.level(s.id)));
    expect(unarmedStrike(c, levelsOf(c))).toMatchObject({ dice: '1d10', source: 'Monk 4 + Samurai (Brawling Blademaster) 4' });
  });

  it('give up, keep or gain a flurry', () => {
    for (const a of ['Sensei', 'Tetori', 'Water Dancer']) {
      const c = withClass('monk', 5, '3/4', [a]);
      expect(flurries(c, levelsOf(c), 3)).toEqual([]);
    }
    const strangler = withClass('brawler', 5, 'full', ['Strangler']);
    expect(flurries(strangler, levelsOf(strangler), 5)).toEqual([]);
    // Sacred Fist: as the monk's, on the warpriest's own BAB.
    const fist = withClass('warpriest', 8, '3/4', ['Sacred Fist']);
    expect(flurries(fist, levelsOf(fist), 6)[0]).toMatchObject({ name: 'Flurry of Blows', attacks: [4, 4, -1, -1] });
    const ascetic = withClass('kineticist', 1, '3/4', ['Elemental Ascetic']);
    expect(flurries(ascetic, levelsOf(ascetic), 0)[0]).toMatchObject({ name: 'Elemental Flurry', attacks: [-2, -2] });
  });

  it('count as unarmed sources for the Offense row', () => {
    expect(hasUnarmedSource(withClass('warpriest', 1, '3/4', ['Sacred Fist']))).toBe(true);
    expect(hasUnarmedSource(withClass('kineticist', 1, '3/4', ['Elemental Ascetic']))).toBe(true);
    expect(hasUnarmedSource(withClass('brawler', 1, 'full', ['Strangler']))).toBe(false);
  });
});
