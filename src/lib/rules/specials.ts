// Special abilities for magic weapons, ammunition, armor and shields (PF1 Core Rulebook
// and a few common later ones). Most are priced as extra enhancement: a +1 flaming
// longsword costs as a +2 weapon. A few have a flat price instead.
import type { GearSpecial } from '../model/types';

export type SpecialFor = 'weapon' | 'ammo' | 'armor' | 'shield';

export interface SpecialDef {
  name: string;
  /** Priced as this much extra enhancement; 0 when `price` is flat. */
  bonus: number;
  /** Flat price in gp; 0 when priced by bonus. */
  price: number;
  for: SpecialFor[];
  /** Dice it adds to weapon damage (flaming: 1d6 fire). */
  damage?: { dice: string; type: string; /** Only against some targets (holy vs evil): added switched off. */ conditional?: boolean };
  summary: string;
}

const W: SpecialFor[] = ['weapon'];
const WA: SpecialFor[] = ['weapon', 'ammo'];
const A: SpecialFor[] = ['armor'];
const S: SpecialFor[] = ['shield'];
const AS: SpecialFor[] = ['armor', 'shield'];
const d = (name: string, bonus: number, on: SpecialFor[], summary: string, damage?: SpecialDef['damage']): SpecialDef => ({ name, bonus, price: 0, for: on, summary, damage });
const flat = (name: string, price: number, on: SpecialFor[], summary: string): SpecialDef => ({ name, bonus: 0, price, for: on, summary });

export const SPECIALS: SpecialDef[] = [
  // --- Weapons and ammunition
  d('Bane', 1, WA, '+2 enhancement and +2d6 damage against one kind of creature.', { dice: '2d6', type: 'bane', conditional: true }),
  d('Corrosive', 1, WA, '+1d6 acid damage.', { dice: '1d6', type: 'acid' }),
  d('Cunning', 1, W, '+4 to confirm criticals against creatures you have Knowledge ranks about.'),
  d('Defending', 1, W, 'Move enhancement bonus to AC each round.'),
  d('Distance', 1, WA, 'Doubles the range increment.'),
  d('Flaming', 1, WA, '+1d6 fire damage.', { dice: '1d6', type: 'fire' }),
  d('Frost', 1, WA, '+1d6 cold damage.', { dice: '1d6', type: 'cold' }),
  d('Furious', 1, W, '+2 enhancement while raging.'),
  d('Ghost touch', 1, WA, 'Full damage to incorporeal creatures.'),
  d('Keen', 1, W, 'Doubles the threat range (piercing and slashing melee weapons). Applied to the crit range automatically.'),
  d('Ki focus', 1, W, 'Use ki attacks through the weapon.'),
  d('Merciful', 1, WA, '+1d6 damage, all of it nonlethal.', { dice: '1d6', type: 'nonlethal' }),
  d('Mighty cleaving', 1, W, 'One extra Cleave attack.'),
  d('Returning', 1, W, 'A thrown weapon flies back to you.'),
  d('Seeking', 1, WA, 'Ignores miss chances from concealment.'),
  d('Shock', 1, WA, '+1d6 electricity damage.', { dice: '1d6', type: 'electricity' }),
  d('Spell storing', 1, W, 'Holds a targeted spell of up to 3rd level.'),
  d('Throwing', 1, W, 'A melee weapon can be thrown (range increment 10 ft).'),
  d('Thundering', 1, WA, '+1d8 sonic damage on a critical hit (more with a higher multiplier).'),
  d('Vicious', 1, W, '+2d6 damage to the target and 1d6 to you.', { dice: '2d6', type: 'vicious' }),
  d('Anarchic', 2, WA, '+2d6 damage against lawful creatures; counts as chaotic.', { dice: '2d6', type: 'vs lawful', conditional: true }),
  d('Axiomatic', 2, WA, '+2d6 damage against chaotic creatures; counts as lawful.', { dice: '2d6', type: 'vs chaotic', conditional: true }),
  d('Disruption', 2, W, 'Undead struck must save (Will DC 14) or be destroyed. Bludgeoning weapons.'),
  d('Flaming burst', 2, WA, '+1d6 fire damage, and +1d10 more on a critical hit.', { dice: '1d6', type: 'fire' }),
  d('Holy', 2, WA, '+2d6 damage against evil creatures; counts as good.', { dice: '2d6', type: 'vs evil', conditional: true }),
  d('Icy burst', 2, WA, '+1d6 cold damage, and +1d10 more on a critical hit.', { dice: '1d6', type: 'cold' }),
  d('Shocking burst', 2, WA, '+1d6 electricity damage, and +1d10 more on a critical hit.', { dice: '1d6', type: 'electricity' }),
  d('Unholy', 2, WA, '+2d6 damage against good creatures; counts as evil.', { dice: '2d6', type: 'vs good', conditional: true }),
  d('Wounding', 2, W, '1 bleed damage per hit, stacking.'),
  d('Speed', 3, W, 'One extra attack in a full attack (does not stack with haste).'),
  d('Brilliant energy', 4, WA, 'Ignores armor and shield bonuses.'),
  d('Dancing', 4, W, 'Fights on its own for 4 rounds.'),
  d('Vorpal', 5, W, 'Severs the head on a confirmed natural 20. Slashing melee weapons.'),
  // --- Armor and shields
  d('Fortification, light', 1, AS, '25% chance to turn a critical hit or sneak attack into a normal hit.'),
  d('Fortification, moderate', 3, AS, '50% chance to turn a critical hit or sneak attack into a normal hit.'),
  d('Fortification, heavy', 5, AS, '75% chance to turn a critical hit or sneak attack into a normal hit.'),
  d('Ghost touch', 3, AS, 'Counts against incorporeal attacks; incorporeal creatures can wear it.'),
  d('Invulnerability', 3, A, 'DR 5/magic.'),
  d('Spell resistance 13', 2, AS, 'Spell resistance 13.'),
  d('Spell resistance 15', 3, AS, 'Spell resistance 15.'),
  d('Spell resistance 17', 4, AS, 'Spell resistance 17.'),
  d('Spell resistance 19', 5, AS, 'Spell resistance 19.'),
  d('Wild', 3, AS, 'Keeps its bonuses while you are wild shaped.'),
  d('Arrow catching', 1, S, 'Ranged attacks at nearby targets veer toward you.'),
  d('Bashing', 1, S, 'Shield bash damage as two sizes larger, and counts as a +1 weapon.'),
  d('Blinding', 1, S, 'Twice a day, a flash blinds those within 20 ft (Reflex DC 14).'),
  d('Animated', 2, S, 'Floats and protects you for 4 rounds, leaving your hands free.'),
  d('Arrow deflection', 2, S, 'Deflect one ranged attack a round (Reflex DC 20).'),
  d('Reflecting', 5, S, 'Once a day, reflects a spell back at its caster.'),
  flat('Glamered', 2700, A, 'Looks like normal clothing on command.'),
  flat('Shadow', 3750, A, '+5 competence bonus on Stealth.'),
  flat('Slick', 3750, A, '+5 competence bonus on Escape Artist.'),
  flat('Shadow, improved', 15000, A, '+10 competence bonus on Stealth.'),
  flat('Slick, improved', 15000, A, '+10 competence bonus on Escape Artist.'),
  flat('Energy resistance', 18000, AS, 'Resist 10 against one energy type.'),
  flat('Energy resistance, improved', 42000, AS, 'Resist 20 against one energy type.'),
  flat('Energy resistance, greater', 66000, AS, 'Resist 30 against one energy type.'),
  flat('Etherealness', 49000, A, 'Become ethereal once a day.'),
  flat('Undead controlling', 49000, AS, 'Control up to 26 HD of undead a day.'),
];

/** The library entries that can go on this kind of gear. */
export const specialsFor = (what: SpecialFor): SpecialDef[] => SPECIALS.filter((s) => s.for.includes(what));

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The library entry for a special ability by name on this kind of gear (names repeat: ghost touch differs on weapons and armor). */
export const findSpecial = (name: string, what: SpecialFor): SpecialDef | undefined => SPECIALS.find((s) => same(s.name, name) && s.for.includes(what));

export const hasSpecial = (specials: Pick<GearSpecial, 'name'>[] | undefined, name: string) => !!specials?.some((s) => same(s.name, name));

/** The damage type text a special ability's extra dice carry, so they can be found again when it is removed: "fire (flaming)". */
export const specialDamageType = (def: Pick<SpecialDef, 'name' | 'damage'>) => (def.damage ? `${def.damage.type} (${def.name.toLowerCase()})` : '');
