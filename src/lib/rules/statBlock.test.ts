import { describe, expect, it } from 'vitest';
import fixture from '../../../scripts/fixtures/valeros.json';
import { normalize } from '../model/normalize';
import { derive } from './derive';
import { crFromLevels, statBlock, statBlockText, xpForCr } from './statBlock';

describe('challenge rating', () => {
  it('is class levels − 1, or − 2 for NPC classes only, stepping down below 1', () => {
    expect(crFromLevels([{ name: 'Fighter', levels: 4 }, { name: 'Rogue', levels: 1 }])).toBe('4');
    expect(crFromLevels([{ name: 'Warrior', levels: 5 }])).toBe('3');
    expect(crFromLevels([{ name: 'Warrior', levels: 2 }, { name: 'Fighter', levels: 1 }])).toBe('2');
    expect(crFromLevels([{ name: 'Fighter', levels: 1 }])).toBe('1/2');
    expect(crFromLevels([{ name: 'Commoner', levels: 1 }])).toBe('1/3');
    expect(crFromLevels([])).toBe('');
  });
  it('gives the XP award', () => {
    expect([xpForCr('1/3'), xpForCr('4'), xpForCr('12'), xpForCr('?')]).toEqual([135, 1200, 19200, null]);
  });
});

describe('stat block', () => {
  const c = normalize(fixture);
  const text = statBlockText(statBlock(c, derive(c)));

  it('reads like a Bestiary entry', () => {
    expect(text).toContain('Valeros — CR 4');
    expect(text).toContain('XP 1,200');
    expect(text).toContain('Human fighter 4/rogue 1');
    expect(text).toMatch(/^AC 21, touch 13, flat-footed 19 \(.*\+6 armor.*\+2 shield.*\)$/m);
    expect(text).toMatch(/^Fort \+5, Ref \+4, Will \+0$/m);
    expect(text).toMatch(/^Melee \+1 longsword \+4 \(1d8\+8\/19–20\)$/m);
    expect(text).toMatch(/^Ranged composite longbow \(\+2\) \+4 \(1d8\+2\/×3\)$/m);
    expect(text).toMatch(/^Str 17, Dex 14, Con 14, Int 12, Wis 10, Cha 8$/m);
    expect(text).toMatch(/^Skills .*Perception \+6/m);
    expect(text).toMatch(/^Feats Cleave, Dodge, Iron Will, Power Attack/m);
  });

  it('uses a typed challenge rating over the worked-out one', () => {
    const boss = normalize(fixture);
    boss.npc.cr = '6';
    const sb = statBlock(boss, derive(boss));
    expect([sb.cr, sb.xp]).toEqual(['6', 2400]);
  });
});
