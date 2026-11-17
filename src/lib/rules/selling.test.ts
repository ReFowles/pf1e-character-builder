import { describe, expect, it } from 'vitest';
import { make, newCharacter } from '../model/defaults';
import type { Item } from '../model/types';
import { addGp, gearSaleValue, saleTotal, sellGear, sellItem, sellValue } from './selling';

const item = (name: string, extra: Partial<Item> = {}): Item => ({ ...make.item(), name, ...extra });

describe('selling', () => {
  it('sells for half, trade goods for full value', () => {
    expect(sellValue(item('Longsword', { price: 15 }))).toBe(7.5);
    expect(sellValue(item('Silk', { price: 20, quantity: 3, tradeGood: true }))).toBe(60);
    expect(sellValue(item('Arrows', { price: 0.05, quantity: 20 }), 10)).toBe(0.25);
  });

  it('values a used wand by its charges left', () => {
    expect(sellValue(item('Wand of Cure Light Wounds (CL 1)', { price: 750, consumable: 'charges', charges: 20 }))).toBe(150);
    expect(sellValue(item('Wand of Shield', { price: 750, consumable: 'charges', charges: 0 }))).toBe(0);
  });

  it('adds gp to the purse as gp, sp and cp', () => {
    const coins = { pp: 0, gp: 1, sp: 0, cp: 0 };
    addGp(coins, 7.53);
    expect(coins).toEqual({ pp: 0, gp: 8, sp: 5, cp: 3 });
  });

  it('sells part of a stack', () => {
    const c = newCharacter();
    const potions = item('Potion of Cure Light Wounds', { price: 50, quantity: 3 });
    c.items.push(potions);
    expect(sellItem(c, potions, { count: 2 })).toBe(50);
    expect(potions.quantity).toBe(1);
    expect(c.currency.carried.gp).toBe(50);
  });

  it('sells a container with or without its contents', () => {
    const c = newCharacter();
    const pack = item('Backpack', { price: 2, isContainer: true });
    const pouch = item('Pouch', { price: 1, isContainer: true, containerId: pack.id });
    const gem = item('Gem', { price: 100, tradeGood: true, containerId: pouch.id });
    c.items.push(pack, pouch, gem);
    expect(saleTotal(c.items, pack, { withContents: true })).toBe(101.5);
    expect(saleTotal(c.items, pack)).toBe(1);
    sellItem(c, pack);
    expect(c.items.map((i) => [i.name, i.containerId])).toEqual([['Pouch', null], ['Gem', pouch.id]]);
    sellItem(c, pouch, { withContents: true });
    expect(c.items).toEqual([]);
    expect(c.currency.carried).toMatchObject({ gp: 101, sp: 5 });
  });

  it('sells weapons and armor at half their full value', () => {
    const c = newCharacter();
    const sword = { ...make.weapon(), name: 'Longsword +1', price: 15, enhancement: 1 };
    const daggers = { ...make.weapon(), name: 'Dagger', price: 2, quantity: 4 };
    c.weapons.push(sword, daggers);
    // 15 + 300 masterwork + 2,000 enhancement.
    expect(gearSaleValue(sword, 'weapon')).toBe(1157.5);
    expect(sellGear(c, daggers, 'weapon', 3)).toBe(3);
    expect(daggers.quantity).toBe(1);
    sellGear(c, sword, 'weapon');
    expect(c.weapons.map((w) => w.name)).toEqual(['Dagger']);
    expect(c.currency.carried.gp).toBe(1160);
    expect(c.currency.carried.sp).toBe(5);
  });
});
