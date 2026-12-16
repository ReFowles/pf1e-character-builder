import { describe, expect, it } from 'vitest';
import { addBackgroundSkills, make, newCharacter } from '../model/defaults';
import type { Character } from '../model/types';
import { unitValue } from './items';
import { derive } from './derive';
import { evaluate } from './expr';
import { iteratives } from './tables';

/** Level 3 human fighter: Str 16, Dex 14, Con 14, chain shirt + heavy shield. */
function fighter(): Character {
  const c = newCharacter();
  c.abilities.str.base = 14;
  c.abilities.str.racial = 2;
  c.abilities.dex.base = 14;
  c.abilities.con.base = 14;
  const k = { ...make.classDef(), name: 'Fighter', hd: 10, bab: 'full' as const, goodSaves: ['fort' as const], classSkills: ['climb'] };
  c.classes = [k];
  c.favoredClassIds = [k.id];
  c.levels = [6, 6, 7].map((roll) => ({ ...make.level(k.id), hpRoll: roll }));
  c.armor = [
    { ...make.armor('armor'), name: 'Chain shirt', acBonus: 4, maxDex: 4, checkPenalty: -2, category: 'light' },
    { ...make.armor('shield'), name: 'Heavy steel shield', acBonus: 2, checkPenalty: -2 },
  ];
  c.weapons = [{ ...make.weapon(), name: 'Longsword', damage: '1d8' }];
  return c;
}

describe('derive', () => {
  it('applies non-proficiency penalties to attacks', () => {
    const c = fighter();
    const w = c.weapons[0];
    const base = derive(c).weapons[w.id].attackBreakdown.total;
    w.nonProficient = true;
    expect(derive(c).weapons[w.id].attackBreakdown.total).toBe(base - 4);
    w.nonProficient = false;
    c.armor[0].nonProficient = true;
    c.armor[1].nonProficient = true;
    expect(derive(c).weapons[w.id].attackBreakdown.total).toBe(base - 4);
  });

  it('collects extra damage from the weapon and from active macros', () => {
    const c = fighter();
    const bow = { ...make.weapon(), name: 'Longbow', kind: 'ranged' as const, damage: '1d8' };
    c.weapons.push(bow);
    const sword = c.weapons[0];
    sword.extraDamage = [
      { ...make.extraDamage(), dice: '1d6', type: 'fire' },
      { ...make.extraDamage(), dice: '2d6+1', type: 'precision', active: false },
      { ...make.extraDamage(), dice: 'junk' },
    ];
    const sneak = { ...make.macroDice(), count: 'ceil(@class.fighter.level / 2)', type: 'precision', applies: 'melee' as const };
    c.macros = [{ ...make.macro(), name: 'Sneak Attack', active: true, damageDice: [sneak] }];
    let d = derive(c);
    expect(d.weapons[sword.id].extraDamage).toEqual([
      { notation: '1d6', type: 'fire' },
      { notation: '2d6', type: 'precision', macro: 'Sneak Attack' },
    ]);
    expect(d.weapons[bow.id].extraDamage).toEqual([]);
    c.macros[0].active = false;
    d = derive(c);
    expect(d.weapons[sword.id].extraDamage).toEqual([{ notation: '1d6', type: 'fire' }]);
    c.macros[0].active = true;
    sneak.count = '@class.rogue.level';
    expect(derive(c).macroErrors[sneak.id]).toBe(true);
  });

  it('computes core combat stats', () => {
    const d = derive(fighter());
    expect(d.level).toBe(3);
    expect(d.bab).toBe(3);
    expect(d.hp.max.total).toBe(10 + 2 + 6 + 2 + 7 + 2 + 3);
    expect(d.attack.melee.total).toBe(6);
    expect([d.ac.normal.total, d.ac.touch.total, d.ac.flatFooted.total]).toEqual([18, 12, 16]);
    expect([d.saves.fort.total, d.saves.ref.total, d.saves.will.total]).toEqual([5, 3, 1]);
    expect(d.cmb.total).toBe(6);
    expect(d.cmd.total).toBe(10 + 3 + 3 + 2);
    expect(d.acp).toBe(-4);
    const climb = Object.values(d.skills).find((s) => s.def.key === 'climb')!;
    expect(climb.total).toBe(3 - 4);
    expect(d.xpNext).toBe(9000);
  });

  it('applies size, conditions and macros', () => {
    const c = fighter();
    c.info.size = 'small';
    c.conditions = ['Shaken', 'flatFooted'];
    c.macros = [
      {
        ...make.macro(),
        name: 'Power Attack',
        active: true,
        effects: [
          { ...make.macroEffect(), key: 'attack.melee', value: '-1 - floor(@bab/4)' },
          { ...make.macroEffect(), key: 'damage.melee', value: '2 * (1 + floor(@bab/4))' },
        ],
      },
    ];
    const d = derive(c);
    // 3 BAB + 3 Str + 1 size - 2 shaken - 1 power attack
    expect(d.attack.melee.total).toBe(4);
    expect(d.weapons[c.weapons[0].id].damageBonus).toBe(3 + 2);
    expect(d.cmb.total).toBe(3 + 3 - 1);
    // Flat-footed: no Dex. 10 + 4 + 2 + 1 size
    expect(d.ac.normal.total).toBe(17);
    expect(d.saves.will.total).toBe(-1);
    const stealth = Object.values(d.skills).find((s) => s.def.key === 'stealth')!;
    expect(stealth.total).toBe(2 + 4 - 4 - 2);
  });

  it('tracks weight and load', () => {
    const c = fighter();
    const pack = { ...make.item(), name: 'Bag of holding', isContainer: true, weightless: true, weight: 15 };
    c.items = [pack, { ...make.item(), name: 'Rope', weight: 10, containerId: pack.id }];
    c.armor[0].weight = 25;
    c.currency.carried.gp = 100;
    const d = derive(c);
    expect(d.weight.items).toBe(15);
    expect(d.weight.total).toBe(15 + 25 + 2);
    expect(d.load).toBe('light');
  });
});

describe('derive spellcasting', () => {
  it('uses class tables, bonus spells and domain slots', () => {
    const c = newCharacter();
    c.abilities.wis.base = 16;
    const k = { ...make.classDef(), name: 'Cleric' };
    c.classes = [k];
    c.levels = [1, 2, 3].map(() => make.level(k.id));
    c.spellcasting = [{ ...make.spellcasting(), classId: k.id, ability: 'wis', table: 'cleric', domainSlot: true, spellPenMisc: 2 }];
    const s = derive(c).spellcasting[c.spellcasting[0].id];
    expect(s.casterLevel).toBe(3);
    // Cleric 3: 4/2/1 + bonus (Wis +3: 0/1/1); domain slots reported separately.
    expect(s.slots.slice(0, 4)).toEqual([4, 3, 2, null]);
    expect(s.domain.slice(0, 4)).toEqual([0, 1, 1, 0]);
    expect(s.dcs[2]).toBe(15);
    expect(s.spellPen).toBe(5);
  });

  it('lets manual "other" blocks become castable through misc slots', () => {
    const c = newCharacter();
    c.spellcasting = [{ ...make.spellcasting(), ability: 'cha', casterLevelMisc: 5, slotsMisc: [0, 2, 0, 0, 0, 0, 0, 0, 0, 0] }];
    const s = derive(c).spellcasting[c.spellcasting[0].id];
    expect(s.casterLevel).toBe(5);
    c.spellcasting[0].concentrationMisc = 4;
    expect(derive(c).spellcasting[c.spellcasting[0].id].concentration).toBe(9);
    expect(s.slots.slice(0, 3)).toEqual([null, 2, null]);
  });

  it('applies mythic paragon to potency only and steps the surge die', () => {
    const c = newCharacter();
    c.mythic = { ...c.mythic, enabled: true, tier: 3, paragon: true, surgeUpgrades: 1, path: 'archmage' };
    const d = derive(c);
    const m = d.mythic!;
    expect([m.effectiveTier, m.powerMax, m.surgeDie, m.hp]).toEqual([5, 9, '1d8', 9]);
    expect(d.init.total).toBe(5);
    c.mythic.surgeUpgrades = 9;
    expect(derive(c).mythic!.surgeDie).toBe('2d12');
  });
});

describe('derive round 2', () => {
  it('sums wealth, groups other fcbs and applies mythic', () => {
    const c = fighter();
    c.weapons[0].price = 15;
    c.items = [{ ...make.item(), name: 'Rope', price: 1, quantity: 2, notCarried: true }];
    c.currency.carried.gp = 10;
    c.currency.locations = [{ ...make.coinLocation(), coins: { pp: 1, gp: 0, sp: 5, cp: 0 } }];
    c.levels = c.levels.map((l) => ({ ...l, fcb: { kind: 'other' as const, label: 'Channel', amount: '1/3' } }));
    c.mythic = { ...c.mythic, enabled: true, tier: 3, path: 'champion', abilityIncreases: ['str', 'con', null, null, null] };
    const d = derive(c);
    expect(d.wealth.total).toBe(15 + 2 + 10 + 10.5);
    expect(d.fcb.other).toEqual([{ label: 'Channel', amount: '1', value: 1 }]);
    expect(d.abilities.str.score).toBe(18);
    expect(d.abilities.con.score).toBe(14);
    expect(d.init.total).toBe(2 + 3);
    // 3 levels of d10 at Con +2 (rolls 6/6/7, first max) + 15 mythic, no FCB hp.
    expect(d.hp.max.total).toBe(12 + 8 + 9 + 15);
    expect(d.mythic).toMatchObject({ powerMax: 9, surgeDie: '1d6' });
  });

  it('counts favored class bonuses for every favored class', () => {
    const c = fighter();
    const rogue = { ...make.classDef(), name: 'Rogue', hd: 8, bab: '3/4' as const, goodSaves: ['ref' as const] };
    c.classes.push(rogue);
    c.levels.push({ ...make.level(rogue.id), hpRoll: 4, fcb: { kind: 'hp', label: '', amount: '' } });
    const own = derive(c).fcb.hp;
    c.favoredClassIds.push(rogue.id);
    expect(derive(c).fcb.hp).toBe(own + 1);
  });

  it('applies Toughness by feat name and level-up ability increases', () => {
    const c = fighter();
    const before = derive(c).hp.max.total;
    c.feats.push({ ...make.feat(1), name: 'toughness' });
    expect(derive(c).hp.max.total).toBe(before + 3);
    c.levels.push(...[1, 1].map(() => ({ ...make.level(c.classes[0].id), hpRoll: 5 })));
    expect(derive(c).hp.max.parts.find((p) => p.source === 'Toughness')?.value).toBe(5);
    c.abilities.str.level = 1;
    const d = derive(c);
    expect(d.abilities.str.score).toBe(17);
    expect(d.abilityIncreases).toEqual({ expected: 1, used: 1 });
  });

  it('advances a casting class through prestige levels', () => {
    const c = newCharacter();
    const wiz = { ...make.classDef(), name: 'Wizard', presetId: 'wizard', hd: 6, bab: '1/2' as const, goodSaves: ['will' as const], castingAbility: 'int' as const };
    const ek = { ...make.classDef(), name: 'Eldritch Knight', presetId: 'eldritch-knight', hd: 10, bab: 'full' as const, goodSaves: ['fort' as const], prestige: true, castingAdvance: { which: 'arcane' as const, levels: [2, 3, 4, 5, 6, 7, 8, 9, 10] } };
    c.classes = [wiz, ek];
    c.levels = [
      ...Array.from({ length: 5 }, () => ({ ...make.level(wiz.id), hpRoll: 4 })),
      ...Array.from({ length: 3 }, () => ({ ...make.level(ek.id), hpRoll: 6 })),
    ];
    c.levels[6].spellAdvance = [wiz.id];
    c.levels[7].spellAdvance = [wiz.id];
    c.spellcasting = [{ ...make.spellcasting(), classId: wiz.id, ability: 'int', table: 'wizard' }];
    const d = derive(c);
    expect(d.classLevels[wiz.id]).toBe(5);
    expect(d.castingLevels[wiz.id]).toBe(7);
    expect(d.bab).toBe(2 + 3);
    const sc = d.spellcasting[c.spellcasting[0].id];
    expect(sc.casterLevel).toBe(7);
    expect(sc.base[4]).toBe(1); // 4th-level slot at wizard table row 7
    // Formula references are case-insensitive, so the var key is lowercase.
    expect(evaluate('@class.wizard.casterLevel', d.vars)).toBe(7);
  });
});

describe('skill ranks', () => {
  it('adds bonuses on the ranks to spend', () => {
    const c = fighter();
    const base = derive(c).skillRanks.available;
    c.bonuses.push({ ...make.bonus(), key: 'skillRanks', value: 3, source: 'House rule' });
    const d = derive(c);
    expect(d.skillRanks.available).toBe(base + 3);
    expect(d.skillRanks.breakdown.parts.map((p) => p.source)).toContain('House rule');
    expect(d.skillRanks.background).toBeNull();
  });

  it('keeps background ranks apart under the Background Skills rule', () => {
    const c = fighter();
    const base = derive(c).skillRanks.available;
    addBackgroundSkills(c.skills);
    const rank = (skill: string, ranks: number, subtype?: string) => {
      const e = c.skills.find((s) => s.skill === skill && (subtype === undefined || !s.subtype))!;
      e.ranks = ranks;
      if (subtype !== undefined) e.subtype = subtype;
      return e;
    };
    rank('climb', 2);
    rank('appraise', 3);
    const lore = rank('lore', 2, 'Taverns');
    // Rule off: Lore doesn't exist and every rank is an ordinary one.
    let d = derive(c);
    expect(d.skills[lore.id]).toBeUndefined();
    expect([d.skillRanks.spent, d.skillRanks.available, d.skillRanks.background]).toEqual([5, base, null]);

    c.backgroundSkills = true;
    d = derive(c);
    expect(d.skills[lore.id].background).toBe(true);
    expect(d.skillRanks.background).toMatchObject({ spent: 5, available: 6 });
    expect([d.skillRanks.spent, d.skillRanks.available]).toEqual([2, base]);

    // Past the background pool, background skills use ordinary ranks.
    rank('knowledge', 3, 'History');
    c.bonuses.push({ ...make.bonus(), key: 'skillRanks.background', value: 1, source: 'GM' });
    d = derive(c);
    expect(d.skillRanks.background).toMatchObject({ spent: 7, available: 7 });
    expect(d.skillRanks.spent).toBe(2 + 1);
  });
});

describe('gestalt', () => {
  /** Fighter 3 // Wizard 3: Con 14, Int 10. */
  function gestalt(): { c: Character; ftr: string; wiz: string } {
    const c = fighter();
    const ftr = c.classes[0].id;
    const wiz = { ...make.classDef(), name: 'Wizard', hd: 6, bab: '1/2' as const, goodSaves: ['will' as const], skillRanks: 2, classSkills: ['spellcraft'] };
    c.classes.push(wiz);
    c.gestalt = true;
    for (const l of c.levels) l.gestaltClassId = wiz.id;
    return { c, ftr, wiz: wiz.id };
  }

  it('takes the better progression of both classes each level', () => {
    const { c, ftr, wiz } = gestalt();
    const d = derive(c);
    expect(d.level).toBe(3);
    expect(d.classLevels).toEqual({ [ftr]: 3, [wiz]: 3 });
    expect(d.vars['class.wizard.level']).toBe(3);
    expect(d.bab).toBe(3);
    // Fort 3 (fighter) + Con 2; Ref 1 + Dex 2; Will 3 (wizard) + Wis 0.
    expect([d.saves.fort.total, d.saves.ref.total, d.saves.will.total]).toEqual([5, 3, 3]);
    expect(d.hp.perLevel).toEqual([12, 8, 9]);
    expect(d.skillRanks.available).toBe(6); // max(2, 2) + Int 0, three levels
    expect(d.classSkills.has('spellcraft') && d.classSkills.has('climb')).toBe(true);
    expect(d.gestaltConflicts).toEqual([]);
  });

  it('ignores the second class while the rule is off', () => {
    const { c } = gestalt();
    c.gestalt = false;
    const plain = derive(fighter());
    const d = derive(c);
    expect([d.bab, d.saves.will.total, d.hp.max.total, d.skillRanks.available]).toEqual([plain.bab, plain.saves.will.total, plain.hp.max.total, plain.skillRanks.available]);
    expect(Object.values(d.classLevels)).toEqual([3, 0]);
  });

  it('keeps per-class rounding for ordinary multiclassing', () => {
    const c = newCharacter();
    const rog = { ...make.classDef(), name: 'Rogue', bab: '3/4' as const, goodSaves: ['ref' as const] };
    const wiz = { ...make.classDef(), name: 'Wizard', bab: '1/2' as const, goodSaves: ['will' as const] };
    c.classes = [rog, wiz];
    c.levels = [make.level(rog.id), make.level(wiz.id)];
    const d = derive(c);
    expect(d.bab).toBe(0);
    expect([d.saves.fort.total, d.saves.ref.total, d.saves.will.total]).toEqual([0, 2, 2]);
  });

  it('earns one favored class bonus per level from either side', () => {
    const { c, wiz } = gestalt();
    c.favoredClassIds = [wiz];
    expect(derive(c).fcb.hp).toBe(3);
    c.favoredClassIds.push(c.classes[0].id);
    expect(derive(c).fcb.hp).toBe(3);
  });

  it('flags a class taken on both sides', () => {
    const { c, ftr } = gestalt();
    c.levels[2].classId = c.levels[2].gestaltClassId;
    c.levels[2].gestaltClassId = ftr;
    expect(derive(c).gestaltConflicts.sort()).toEqual(['Fighter', 'Wizard']);
  });
});

describe('macro dice, AC sub-totals and concealment', () => {
  it('targets extra dice at one weapon, attack rolls, saves and skills', () => {
    const c = fighter();
    const bow = { ...make.weapon(), name: 'Longbow', kind: 'ranged' as const, damage: '1d8' };
    c.weapons.push(bow);
    const sword = c.weapons[0];
    const dice = (applies: string, count = '1') => ({ ...make.macroDice(), count, type: 'inspiration', applies });
    c.macros = [
      { ...make.macro(), name: 'Bane', active: true, damageDice: [dice(`weapon:${bow.id}`, '2')] },
      { ...make.macro(), name: 'Inspiration', active: true, damageDice: [dice('skills'), dice('attack.melee'), dice('save.will')] },
    ];
    const d = derive(c);
    expect(d.weapons[bow.id].extraDamage).toEqual([{ notation: '2d6', type: 'inspiration', macro: 'Bane' }]);
    expect(d.weapons[sword.id].extraDamage).toEqual([]);
    expect(d.weapons[sword.id].attackDice).toEqual([{ label: 'Inspiration', notation: '1d6' }]);
    expect(d.weapons[bow.id].attackDice).toEqual([]);
    expect(d.attackDice).toEqual({ melee: [{ label: 'Inspiration', notation: '1d6' }], ranged: [] });
    expect(d.saveDice.will).toEqual([{ label: 'Inspiration', notation: '1d6' }]);
    expect(d.saveDice.fort).toEqual([]);
    const climb = c.skills.find((s) => s.skill === 'climb')!;
    expect(d.skills[climb.id].extraDice).toEqual([{ label: 'Inspiration', notation: '1d6' }]);
  });

  it('lets a macro build on another macro\'s dice with @macro.<name>.dice', () => {
    const c = fighter();
    const sneak = { ...make.macro(), name: 'Sneak Attack', libraryId: 'sneak-attack', active: true, damageDice: [{ ...make.macroDice(), count: '3', type: 'precision' }] };
    const perDie = { ...make.macroDice(), count: '0', bonus: '@macro.sneak-attack.dice', type: 'precision', applies: 'ranged' };
    const goggles = { ...make.macro(), name: 'Per die', active: true, damageDice: [perDie] };
    c.weapons.push({ ...make.weapon(), name: 'Bow', kind: 'ranged' as const, damage: '1d8' });
    c.macros = [goggles, sneak];
    const bow = c.weapons[1];
    let d = derive(c);
    expect(d.vars['macro.sneak-attack.dice']).toBe(3);
    expect(d.weapons[bow.id].extraDamage).toEqual([
      { notation: '+3', type: 'precision', macro: 'Per die' },
      { notation: '3d6', type: 'precision', macro: 'Sneak Attack' },
    ]);
    sneak.active = false;
    d = derive(c);
    expect(d.vars['macro.sneak-attack.dice']).toBe(0);
    expect(d.weapons[bow.id].extraDamage).toEqual([]);
    perDie.bonus = 'nope +';
    expect(derive(c).macroErrors[perDie.id]).toBe(true);
  });

  it('stacks natural armor bonuses apart from armor and keeps them off touch AC', () => {
    const c = fighter();
    const before = derive(c);
    c.naturalArmor = 2;
    c.armor[0].enhancement = 1;
    c.bonuses.push({ ...make.bonus(), key: 'ac.natural', value: 1, type: 'enhancement', source: 'Amulet' });
    const d = derive(c);
    // +2 natural, +1 enhancement to natural armor, +1 enhancement to armor: all apply.
    expect(d.naturalArmor.total).toBe(3);
    expect(d.ac.normal.total).toBe(before.ac.normal.total + 4);
    expect(d.ac.touch.total).toBe(before.ac.touch.total);
    // Mage armor (+4 armor) doesn't stack with the chain shirt's +5 total.
    c.bonuses.push({ ...make.bonus(), key: 'ac', value: 4, type: 'armor', source: 'Mage armor' });
    expect(derive(c).ac.normal.total).toBe(d.ac.normal.total);
  });

  it('uses the highest concealment and adds ability-keyed skill bonuses', () => {
    const c = fighter();
    c.concealment = 20;
    c.macros = [{ ...make.macro(), name: 'Displacement', active: true, effects: [{ ...make.macroEffect(), key: 'concealment', value: '50' }] }];
    expect(derive(c).concealment.total).toBe(50);
    c.macros[0].active = false;
    expect(derive(c).concealment.total).toBe(20);

    const climb = c.skills.find((s) => s.skill === 'climb')!;
    const appraise = c.skills.find((s) => s.skill === 'appraise')!;
    const before = derive(c);
    c.bonuses.push({ ...make.bonus(), key: 'skills.int', value: 2, type: 'enhancement', source: 'Tears to Wine' });
    const d = derive(c);
    expect(d.skills[appraise.id].total).toBe(before.skills[appraise.id].total + 2);
    expect(d.skills[climb.id].total).toBe(before.skills[climb.id].total);
  });

  it('gives macro formulas a caster level', () => {
    const c = fighter();
    const eff = { ...make.macroEffect(), key: 'skills.wis', value: '2 + 3 * min(1, floor(@cl / 9))', type: 'enhancement' as const };
    c.macros = [{ ...make.macro(), name: 'Tears to Wine', active: true, effects: [eff] }];
    expect(derive(c).macroErrors).toEqual({});
    c.spellcasting = [{ ...make.spellcasting(), casterLevel: 9 }];
    const perception = c.skills.find((s) => s.skill === 'perception')!;
    expect(derive(c).skills[perception.id].breakdown.parts.find((p) => p.source === 'Tears to Wine')?.value).toBe(5);
  });

  it('shows situational notes with their stats without adding them', () => {
    const c = fighter();
    const base = derive(c);
    c.situational.push(make.situationalNote('save', '+2 vs fear', 'Bravery'), make.situationalNote('skill.craft.alchemy', '+2 for poisons', ''), make.situationalNote('ac', '  ', ''));
    c.skills.push(make.skill('craft', 'Alchemy'));
    const bless = { ...make.macro(), name: 'Bless', situational: [make.situationalNote('save', '+1 morale vs fear')] };
    c.macros.push(bless);
    let d = derive(c);
    expect(d.saves.will.total).toBe(base.saves.will.total);
    expect(d.notes.saves.fort.map((n) => n.text)).toEqual(['+2 vs fear']);
    expect(d.notes.ac).toEqual([]);
    const alchemy = c.skills.find((s) => s.skill === 'craft' && s.subtype === 'Alchemy')!;
    expect(d.skills[alchemy.id].notes.map((n) => n.text)).toEqual(['+2 for poisons']);
    bless.active = true;
    d = derive(c);
    expect(d.notes.saves.will.map((n) => [n.text, n.source, n.origin])).toEqual([['+2 vs fear', 'Bravery', undefined], ['+1 morale vs fear', 'Bless', 'macro']]);
  });

  it('leaves stashed weapons and armor out of weight, and stashed armor off the body', () => {
    const c = fighter();
    c.armor.forEach((a) => (a.weight = 10));
    c.weapons[0].weight = 4;
    const base = derive(c);
    c.armor[0].notCarried = true;
    c.weapons[0].notCarried = true;
    const d = derive(c);
    expect(d.weight.armor).toBe(base.weight.armor - 10);
    expect(d.weight.weapons).toBe(base.weight.weapons - 4);
    // Still marked equipped, but away: the chain shirt's +4 is gone.
    expect(d.ac.normal.total).toBe(base.ac.normal.total - 4);
    expect(d.wealth.armor).toBe(base.wealth.armor);
  });

  it('counts ammunition in weight and value, and spending it lowers both', () => {
    const c = fighter();
    const bow = { ...make.weapon(), name: 'Longbow', kind: 'ranged' as const, price: 75, weight: 3 };
    const arrows = { ...make.ammoItem('+1 arrows'), quantity: 20, price: 0.05, weight: 0.15, ammo: { ...make.ammo(), enhancement: 1 } };
    c.items.push(arrows);
    bow.ammoIds = [arrows.id];
    c.weapons.push(bow);
    const d = derive(c);
    arrows.quantity = 10;
    const after = derive(c);
    // Ammunition is gear: 0.15 lb and 0.05 + 6 (masterwork) + 40 (+1) gp a piece.
    expect(d.weight.items - after.weight.items).toBeCloseTo(1.5);
    expect(d.wealth.items - after.wealth.items).toBeCloseTo(460.5);
  });

  it('prices special abilities as extra enhancement or a flat amount, and keen doubles the threat range', () => {
    const c = fighter();
    const sword = { ...make.weapon(), name: 'Longsword', price: 15, enhancement: 1, critRange: 19 };
    c.weapons.push(sword);
    expect(derive(c).weapons[sword.id].value).toBe(15 + 300 + 2000);
    sword.specials = [make.special('Flaming', 1), make.special('Keen', 1)];
    // Priced as a +3 weapon.
    expect(derive(c).weapons[sword.id].value).toBe(15 + 300 + 18000);
    expect(derive(c).weapons[sword.id].critRange).toBe(17);
    const mail = { ...make.armor(), name: 'Chain shirt', price: 100, enhancement: 1, specials: [make.special('Glamered', 0, 2700)] };
    c.armor.push(mail);
    expect(derive(c).armor[mail.id].value).toBe(100 + 150 + 1000 + 2700);
    // Fifty +1 flaming arrows cost what a +2 weapon's enhancement does.
    const arrows = { ...make.ammoItem('Arrows'), quantity: 50, price: 0.05, ammo: { ...make.ammo(), enhancement: 1, specials: [make.special('Flaming', 1)] } };
    expect(unitValue(arrows) * 50).toBeCloseTo(2.5 + 300 + 8000);
  });

  it('adds extra attacks at the highest bonus (haste, rapid shot) without stacking the same key', () => {
    const c = fighter();
    c.levels = Array.from({ length: 11 }, () => make.level(c.classes[0].id));
    c.weapons.push({ ...make.weapon(), name: 'Longbow', kind: 'ranged', attackAbility: 'dex', damage: '1d8' });
    const [sword, bow] = c.weapons;
    const on = (key: string, value = '1') => c.macros.push({ ...make.macro(), name: key, active: true, effects: [{ ...make.macroEffect(), key, value }] });
    const attacks = (w: typeof sword) => derive(c).weapons[w.id].attacks;
    const plain = attacks(sword);
    expect(plain).toHaveLength(3);
    on('attack.extra');
    on('attack.extra'); // a second haste doesn't add another
    expect(attacks(sword)).toEqual([plain[0], ...plain]);
    expect(derive(c).extraAttacks).toEqual({ melee: 1, ranged: 1 });
    on('attack.extra.ranged'); // rapid shot: ranged weapons only
    expect(derive(c).weapons[bow.id].extraAttacks).toBe(2);
    expect(derive(c).weapons[sword.id].extraAttacks).toBe(1);
  });

  it('keeps every iterative attack when extras are added', () => {
    expect(iteratives(16)).toEqual([16, 11, 6, 1]);
    expect(iteratives(16, 1)).toEqual([16, 16, 11, 6, 1]);
  });
});
