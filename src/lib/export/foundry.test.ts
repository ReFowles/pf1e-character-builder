import { describe, expect, it } from 'vitest';
import fixture from '../../../scripts/fixtures/valeros.json';
import { make } from '../model/defaults';
import { normalize } from '../model/normalize';
import { derive } from '../rules/derive';
import { toFoundryActor } from './foundry';

describe('Foundry PF1 export', () => {
  const c = normalize(fixture);
  const actor = toFoundryActor(c, derive(c));
  const sys = actor.system as any;
  const item = (name: string) => actor.items.find((i) => i.name === name)!;

  it('carries the actor basics', () => {
    expect([actor.name, actor.type]).toEqual(['Valeros', 'character']);
    expect(sys.abilities.str.value).toBe(17);
    expect(sys.details.alignment).toBe('ng');
    expect(sys.traits.size).toBe('med');
    expect(sys.currency).toEqual({ pp: 2, gp: 143, sp: 18, cp: 40 });
    expect(sys.attributes.hp.offset).toBe(-c.hp.damage);
    expect(sys.details.notes.value).toContain('AC 21, touch 13, flat-footed 19');
  });

  it('exports classes with their levels and rolled hit points', () => {
    expect(item('Fighter').system).toMatchObject({ level: 4, hd: 10, bab: 'high', skillsPerLevel: 2, savingThrows: { fort: { value: 'high' }, will: { value: 'low' } } });
    expect(item('Rogue').system).toMatchObject({ level: 1, hd: 8, bab: 'med' });
  });

  it('exports skill ranks under Foundry codes, with sub-skills for Craft', () => {
    expect(sys.skills.per.rank).toBe(5);
    expect(sys.skills.kdu.rank).toBe(2);
    expect(Object.values(sys.skills.crf.subSkills)).toEqual(expect.arrayContaining([{ name: 'weapons', rank: 2 }]));
    expect(sys.skills.umd).toBeUndefined();
  });

  it('exports feats, traits and gear as items of the right kind', () => {
    expect(item('Power Attack')).toMatchObject({ type: 'feat', system: { subType: 'feat' } });
    expect(item('Reactionary')).toMatchObject({ type: 'feat', system: { subType: 'trait' } });
    expect(item('Longsword')).toMatchObject({ type: 'weapon', system: { enh: 1, masterwork: true, price: { base: 2300, unit: 'gp' } } });
    expect(item('Breastplate')).toMatchObject({ type: 'equipment', system: { subType: 'armor', armor: { value: 6, acp: 4 }, equipped: true } });
    expect(item('Ring of Protection +1')).toMatchObject({ type: 'equipment', system: { subType: 'wondrous', slot: 'ring' } });
    expect(item('Backpack')).toMatchObject({ type: 'loot', system: { subType: 'gear' } });
  });

  it('marks an NPC sheet as an npc actor and a wand as a charged consumable', () => {
    const npc = normalize(fixture);
    npc.npcMode = true;
    npc.items.push({ ...make.item(), name: 'Wand of Magic Missile', consumable: 'charges', charges: 31, magic: true, aura: { school: 'evocation', cl: 1 } });
    const a = toFoundryActor(npc, derive(npc));
    expect(a.type).toBe('npc');
    expect(a.items.find((i) => i.name === 'Wand of Magic Missile')).toMatchObject({ type: 'consumable', system: { subType: 'wand', uses: { per: 'charges', value: 31 }, aura: { school: 'evo' }, cl: 1 } });
  });
});
