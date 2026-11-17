import { describe, expect, it } from 'vitest';
import { consumableKindOf, consumableName, consumablePrice, consumableRows, consumableSpec, useConsumable } from './consumables';
import type { DbSpell } from '../db/types';
import { make } from '../model/defaults';
import { normalize } from '../model/normalize';
import type { Item } from '../model/types';

const spell = (levels: Record<string, number>): DbSpell =>
  ({ name: 'X', school: '', levels, components: '', castingTime: '', range: '', target: '', duration: '', save: '', sr: '', summary: '', description: '', source: '' });

describe('consumables', () => {
  it('prices potions, scrolls and wands from the lowest level and caster level', () => {
    const clw = spell({ cleric: 1, bard: 1, paladin: 1, ranger: 2 });
    expect(consumableSpec(clw, 'potion')).toEqual({ level: 1, casterLevel: 1, classKey: 'cleric' });
    expect(consumablePrice('potion', 1, 1)).toBe(50);
    expect(consumablePrice('wand', 1, 1)).toBe(750);
    expect(consumablePrice('scroll', 0, 1)).toBe(12.5);
    const fireball = spell({ wizard: 3, sorcerer: 3, magus: 3 });
    expect(consumableSpec(fireball, 'wand')).toEqual({ level: 3, casterLevel: 5, classKey: 'wizard' });
    expect(consumablePrice('wand', 3, 5)).toBe(11250);
    expect(consumableSpec(fireball, 'potion')?.casterLevel).toBe(5);
    expect(consumableSpec(spell({ wizard: 5 }), 'wand')).toBeNull();
    expect(consumableName('wand', 'Fireball', { level: 3, casterLevel: 5, classKey: 'wizard' })).toBe('Wand of Fireball (CL 5)');
    expect(consumableName('potion', 'Cure Light Wounds', { level: 1, casterLevel: 1, classKey: 'cleric' })).toBe('Potion of Cure Light Wounds');
  });
});

describe('consumables on the sheet', () => {
  const item = (name: string, extra: Partial<Item> = {}): Item => ({ ...make.item(), name, ...extra });

  it('works out how an item is used up', () => {
    expect(consumableKindOf({ name: 'Wand of Cure Light Wounds (CL 1)' })).toBe('charges');
    expect(consumableKindOf({ name: 'Staff of Healing' })).toBe('charges');
    expect(consumableKindOf({ name: 'Ring of Rams', charges: 30 })).toBe('charges');
    expect(consumableKindOf({ name: 'Potion of Cure Light Wounds' })).toBe('quantity');
    expect(consumableKindOf({ name: "Alchemist's Fire" })).toBe('quantity');
    expect(consumableKindOf({ name: 'Antiplague', category: 'remedy' })).toBe('quantity');
    expect(consumableKindOf({ name: 'Rope, silk' })).toBe('');
    expect(consumableKindOf({ name: 'Acidic Ring' })).toBe('');
  });

  it('lists consumables on the character, including in a bag of holding, but not those left behind', () => {
    const bag = item('Bag of Holding', { isContainer: true, weightless: true });
    const mule = item('Mule packs', { isContainer: true, notCarried: true });
    const items = [
      bag,
      mule,
      item('Potion of Cure Light Wounds', { consumable: 'quantity', quantity: 3, containerId: bag.id }),
      item('Wand of Shield', { consumable: 'charges', charges: 0 }),
      item('Scroll of Fly', { consumable: 'quantity', containerId: mule.id }),
      item('Rope'),
    ];
    expect(consumableRows(items).map((r) => [r.item.name, r.kind, r.left])).toEqual([
      ['Potion of Cure Light Wounds', 'quantity', 3],
      ['Wand of Shield', 'charges', 0],
    ]);
  });

  it('spends a charge or one from the stack, never below zero', () => {
    const wand = item('Wand', { consumable: 'charges', charges: 1 });
    expect(useConsumable(wand)).toBe(true);
    expect(useConsumable(wand)).toBe(false);
    expect(wand.charges).toBe(0);
    const potions = item('Potion', { consumable: 'quantity', quantity: 2 });
    useConsumable(potions);
    expect(potions.quantity).toBe(1);
    expect(useConsumable(item('Rope', { quantity: 5 }))).toBe(false);
  });

  it('marks existing gear when an older character loads', () => {
    const c = normalize({ schemaVersion: 16, items: [{ name: 'Wand of Magic Missile', charges: 12 }, { name: 'Potion of Bless' }, { name: 'Bedroll' }] });
    expect(c.items.map((i) => i.consumable)).toEqual(['charges', 'quantity', '']);
  });
});
