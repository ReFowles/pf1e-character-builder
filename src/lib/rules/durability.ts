import type { ArmorPiece, Weapon } from '../model/types';
import { MATERIALS } from './materials';

export interface Durability {
  hardness: number;
  hp: number;
  damage: number;
  broken: boolean;
  destroyed: boolean;
}

type Frame = 'blade' | 'metal-hafted' | 'hafted' | 'projectile';
type Size = 'light' | 'one-handed' | 'two-handed';

const WEAPONS: Record<Frame, Record<Size, [number, number]>> = {
  blade: { light: [10, 2], 'one-handed': [10, 5], 'two-handed': [10, 10] },
  'metal-hafted': { light: [10, 10], 'one-handed': [10, 20], 'two-handed': [10, 20] },
  hafted: { light: [5, 2], 'one-handed': [5, 5], 'two-handed': [5, 10] },
  projectile: { light: [5, 5], 'one-handed': [5, 5], 'two-handed': [5, 5] },
};

const NOT_AN_OBJECT = /\b(unarmed|bite|claw|gore|slam|tail|talon|hoof|tentacle|wing)\b/i;
const METAL_HAFTED = /\b(mace|morningstar|flail|hammer|pick|warhammer|maul|light hammer|heavy pick|earth breaker)\b/i;
const WOODEN_HAFTED = /\b(club|quarterstaff|staff|spear|javelin|longspear|trident|lance|shortspear|halberd|glaive|guisarme|ranseur|bardiche|pike|polearm|greatclub)\b/i;

function weaponFrame(w: Pick<Weapon, 'name' | 'kind' | 'handedness'>): Frame {
  if (w.kind === 'ranged' && !WOODEN_HAFTED.test(w.name)) return 'projectile';
  if (METAL_HAFTED.test(w.name)) return 'metal-hafted';
  if (WOODEN_HAFTED.test(w.name)) return 'hafted';
  return 'blade';
}

function weaponSize(w: Pick<Weapon, 'handedness' | 'damageMultiplier'>): Size {
  if (w.handedness === 'light' || w.handedness === 'one-handed' || w.handedness === 'two-handed') return w.handedness;
  return w.damageMultiplier >= 1.5 ? 'two-handed' : 'one-handed';
}

function shieldStats(a: Pick<ArmorPiece, 'name' | 'category' | 'material'>): [number, number] {
  const text = `${a.category} ${a.name}`.toLowerCase();
  const wooden = /\bwood/.test(text) || a.material === 'darkwood';
  if (/buckler/.test(text)) return [10, 5];
  if (/tower/.test(text)) return [5, 20];
  if (/heavy/.test(text)) return wooden ? [5, 15] : [10, 20];
  return wooden ? [5, 7] : [10, 10];
}

const armorHardness = (a: Pick<ArmorPiece, 'name'>) => (/\b(padded|leather|hide|quilted)\b/i.test(a.name) ? 2 : /\bwood/i.test(a.name) ? 5 : 10);

function finish(base: [number, number], g: { material: Weapon['material']; enhancement: number; hardness: number | null; hp: number | null; hpDamage: number }): Durability {
  const m = g.material ? MATERIALS[g.material] : undefined;
  const enh = Math.max(0, g.enhancement);
  let hardness = (m ? m.hardness : base[0]) + 2 * enh;
  let hp = (g.material === 'adamantine' ? Math.floor((base[1] * 4) / 3) : base[1]) + 10 * enh;
  if (g.hardness !== null) hardness = g.hardness;
  if (g.hp !== null) hp = g.hp;
  const damage = Math.max(0, g.hpDamage);
  return { hardness, hp, damage, broken: hp > 0 && damage * 2 >= hp, destroyed: hp > 0 && damage >= hp };
}

export function weaponDurability(w: Weapon): Durability | null {
  if (NOT_AN_OBJECT.test(w.name)) return null;
  return finish(WEAPONS[weaponFrame(w)][weaponSize(w)], w);
}

export function armorDurability(a: ArmorPiece): Durability {
  const base: [number, number] = a.kind === 'shield' ? shieldStats(a) : [armorHardness(a), Math.max(0, a.acBonus) * 5];
  return finish(base, a);
}
