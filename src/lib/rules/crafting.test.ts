import { describe, expect, it } from 'vitest';
import { make, newCharacter } from '../model/defaults';
import { bonus, stack } from './bonuses';
import { craftCheck, craftDc, craftSpeed, craftedItem, isComplete, logSession, materialsCost, sessionProgress, sessionsLeft, suggestedSteps } from './crafting';
import { derive } from './derive';
import { payGp } from './selling';

const step = (label: string, op: 'add' | 'mul', value: number, dc = 0, enabled = true) => make.craftStep(label, op, value, dc, enabled);

describe('crafting speed', () => {
  const dc = step('Working faster', 'mul', 2, 5);
  const fcb = step('FCB', 'add', 1000);
  const ab = step('Arcane Builder', 'mul', 1.25);
  const mc = step('Mythic Crafter', 'mul', 2);
  const cm = step('Crafting Mastery', 'mul', 2);
  const cc = step('Cooperative Crafting', 'mul', 2);

  it('applies the steps in order, so the order changes the pace', () => {
    expect(craftSpeed([dc, fcb, ab, mc, cm, cc]).total).toBe(30000);
    expect(craftSpeed([dc, ab, fcb, mc, cm, cc]).total).toBe(28000);
    expect(craftSpeed([dc, ab, mc, fcb, cm, cc]).total).toBe(24000);
    expect(craftSpeed([dc, ab, mc, cm, fcb, cc]).total).toBe(22000);
    expect(craftSpeed([dc, ab, mc, cm, cc, fcb]).total).toBe(21000);
    expect(craftSpeed([dc, ab, mc, cm, cc]).total).toBe(20000);
  });

  it('reports the running pace after each step and skips steps that are off', () => {
    const off = { ...ab, enabled: false };
    const { total, after } = craftSpeed([dc, off, fcb]);
    expect(total).toBe(3000);
    expect([after[dc.id], after[off.id], after[fcb.id]]).toEqual([2000, 2000, 3000]);
    expect(craftSpeed([]).total).toBe(1000);
  });
});

describe('crafting checks and DCs', () => {
  it('stacks crafting-only bonuses with the skill by type', () => {
    const skill = stack([bonus('skill', 10, 'Ranks'), { key: 'skills', value: 2, type: 'competence', source: 'Circlet' }]);
    const check = craftCheck(skill, [
      { key: 'craft.check', value: 5, type: 'luck', source: "Crafter's Fortune" },
      { key: 'craft.check', value: 1, type: 'competence', source: 'Guidance' },
      { key: 'craft.check', value: 2, type: 'circumstance', source: 'Valet' },
    ]);
    // Guidance's competence +1 loses to the circlet's +2.
    expect(check.total).toBe(10 + 2 + 5 + 2);
    expect(check.parts.find((p) => p.source === 'Guidance')?.applied).toBe(false);
  });

  it('reaches the check through a macro on the craft.check key', () => {
    const c = newCharacter();
    c.macros.push({ ...make.macro(), name: "Crafter's Fortune", active: true, effects: [{ ...make.macroEffect(), key: 'craft.check', value: '5', type: 'luck' }] });
    expect(derive(c).craftBonuses.map((b) => [b.value, b.type])).toEqual([[5, 'luck']]);
  });

  it('sets the DC from caster level, missing prerequisites and working faster', () => {
    const p = { ...make.craftProject('magic'), cl: 8, dcMod: 5 };
    expect(craftDc(p, [])).toBe(18);
    expect(craftDc(p, [step('Working faster', 'mul', 2, 5)])).toBe(23);
    expect(craftDc(p, [step('Working faster', 'mul', 2, 5, false)])).toBe(18);
    expect(craftDc({ ...make.craftProject('mundane'), dc: 15, dcMod: 10 }, [step('Working faster', 'mul', 2, 5)])).toBe(25);
  });
});

describe('crafting projects', () => {
  it('costs half the price for magic items and a third for mundane ones', () => {
    expect(materialsCost({ kind: 'magic', price: 4000 })).toBe(2000);
    expect(materialsCost({ kind: 'mundane', price: 50 })).toBe(16.67);
  });

  it('logs a day at the pace for magic items and stops at the price', () => {
    const p = { ...make.craftProject('magic'), name: 'Belt', price: 4000, cl: 8 };
    const steps = [step('Working faster', 'mul', 2, 5)];
    const day = sessionProgress(p, steps, 0);
    expect(day).toBe(2000);
    expect(sessionsLeft(p, day)).toBe(2);
    logSession(p, day);
    logSession(p, day);
    logSession(p, day);
    expect([p.progress, p.sessions, isComplete(p)]).toEqual([4000, 3, true]);
    expect(craftedItem(p)).toMatchObject({ name: 'Belt', price: 4000, magic: true, aura: { cl: 8 } });
  });

  it('logs a week of check × DC in silver for mundane items, and nothing on a failed check', () => {
    const p = { ...make.craftProject('mundane'), price: 50, dc: 15 };
    expect(sessionProgress(p, [], 20)).toBe(30);
    expect(sessionProgress(p, [], 14)).toBe(0);
    expect(sessionsLeft(p, 30)).toBe(2);
    expect(sessionsLeft(p, 0)).toBeNull();
  });

  it('suggests the common steps once, switching on the ones the sheet has', () => {
    const c = newCharacter();
    c.feats.push({ ...make.feat(), name: 'Cooperative Crafting' });
    c.mythic.feats.push({ ...make.mythicEntry(), name: 'Mythic Crafter' });
    const steps = suggestedSteps(c);
    expect(steps.filter((s) => s.enabled).map((s) => s.label)).toEqual(['Mythic Crafter', 'Cooperative Crafting']);
    c.crafting.steps = steps;
    expect(suggestedSteps(c)).toEqual([]);
  });
});

describe('paying from a purse', () => {
  const purse = (pp: number, gp: number, sp: number, cp: number) => ({ pp, gp, sp, cp });

  it('spends gold first and leaves the rest alone', () => {
    const coins = purse(2, 143, 18, 40);
    expect(payGp(coins, 100)).toBe(true);
    expect(coins).toEqual(purse(2, 43, 18, 40));
  });

  it('breaks platinum when the gold runs out, and makes change', () => {
    const coins = purse(3, 5, 0, 0);
    expect(payGp(coins, 12.5)).toBe(true);
    // 5 gp, then one platinum broken: 10 gp − 7.5 gp = 2 gp 5 sp back.
    expect(coins).toEqual(purse(2, 2, 5, 0));
  });

  it('takes nothing when the purse is short', () => {
    const coins = purse(0, 5, 0, 0);
    expect(payGp(coins, 6)).toBe(false);
    expect(coins).toEqual(purse(0, 5, 0, 0));
  });
});
