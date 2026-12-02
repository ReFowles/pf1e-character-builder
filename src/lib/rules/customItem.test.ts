import { describe, expect, it } from 'vitest';
import { make } from '../model/defaults';
import type { CraftComponent } from '../model/types';
import { buildPrice, componentPrice } from './customItem';

const part = (kind: CraftComponent['kind'], extra: Partial<CraftComponent> = {}): CraftComponent => ({ ...make.craftComponent(kind), ...extra });

describe('custom magic item pricing', () => {
  it('prices bonuses by their square', () => {
    expect(componentPrice(part('ability', { bonus: 4 }))).toBe(16000);
    expect(componentPrice(part('deflection', { bonus: 2 }))).toBe(8000);
    expect(componentPrice(part('saveResistance', { bonus: 3 }))).toBe(9000);
    expect(componentPrice(part('skill', { bonus: 5 }))).toBe(2500);
    expect(componentPrice(part('spellResistance', { bonus: 15 }))).toBe(30000);
    expect(componentPrice(part('spellResistance', { bonus: 12 }))).toBe(0);
  });

  it('prices spell effects by level and caster level', () => {
    expect(componentPrice(part('spellPotion', { spellLevel: 1, casterLevel: 1 }))).toBe(50);
    expect(componentPrice(part('spellScroll', { spellLevel: 3, casterLevel: 5 }))).toBe(375);
    expect(componentPrice(part('spellWand', { spellLevel: 0, casterLevel: 1 }))).toBe(375);
    // Boots of speed-style: command word, haste (3rd, CL 5).
    expect(componentPrice(part('spellCommand', { spellLevel: 3, casterLevel: 5 }))).toBe(27000);
    // Continuous mage armor (1st, CL 1, hours): 2,000; from a rounds spell it is four times as much; once a day a fifth.
    expect(componentPrice(part('spellContinuous', { spellLevel: 1, casterLevel: 1, duration: 'hours' }))).toBe(2000);
    expect(componentPrice(part('spellContinuous', { spellLevel: 1, casterLevel: 1, duration: 'rounds' }))).toBe(8000);
    expect(componentPrice(part('spellCommand', { spellLevel: 1, casterLevel: 1, perDay: 1 }))).toBe(360);
  });

  it('combines parts: the dearest in full and the rest at 1½, double when slotless, then the adjustment', () => {
    const dex = part('ability', { bonus: 4 });
    const con = part('ability', { bonus: 2 });
    // A belt with +4 and +2: 16,000 + 4,000 × 1.5.
    const belt = buildPrice({ components: [con, dex], slotless: false, adjust: 0 });
    expect(belt.total).toBe(22000);
    expect(belt.parts.map((p) => p.counted)).toEqual([6000, 16000]);
    expect(buildPrice({ components: [dex], slotless: true, adjust: 0 }).total).toBe(32000);
    expect(buildPrice({ components: [dex], slotless: false, adjust: -30 }).total).toBe(11200);
    expect(buildPrice({ components: [], slotless: false, adjust: 0 }).total).toBe(0);
  });

  it('suggests the highest spell caster level', () => {
    expect(buildPrice({ components: [part('spellCommand', { casterLevel: 5 }), part('spellContinuous', { casterLevel: 9 }), part('ability')], slotless: false, adjust: 0 }).casterLevel).toBe(9);
  });
});
