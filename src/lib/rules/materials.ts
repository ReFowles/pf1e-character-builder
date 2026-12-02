// Special materials (Core Rulebook; checked against the SRD's special materials and
// damaging objects pages). Each lists what it changes and what it costs by item type.
// Items store their ordinary statistics (weight, check penalty, max Dex, category);
// derive() applies the material on top, so changing material never loses data.

export type MaterialId = '' | 'adamantine' | 'cold-iron' | 'darkwood' | 'dragonhide' | 'mithral' | 'silver';
/** What an item is, for pricing: a weapon, armor (or a shield), or one piece of ammunition. */
export type GearKind = 'weapon' | 'armor' | 'ammo';
export type Handedness = '' | 'light' | 'one-handed' | 'two-handed' | 'ranged';

export interface Material {
  name: string;
  /** Hardness and hit points per inch of thickness. */
  hardness: number;
  hpPerInch: number;
  /** Weight multiplier (½ for mithral and darkwood). */
  weight: number;
  /** Always masterwork; where true, the masterwork cost is part of the material's price. */
  masterwork: boolean;
  /** What it can be made into. */
  for: ('weapon' | 'ammo' | 'armor' | 'shield')[];
  /** Damage reduction it overcomes (weapons and ammunition). */
  overcomes?: string;
  /** One-line summary for pickers. */
  summary: string;
}

export const MATERIALS: Record<Exclude<MaterialId, ''>, Material> = {
  adamantine: {
    name: 'Adamantine',
    hardness: 20,
    hpPerInch: 40,
    weight: 1,
    masterwork: true,
    for: ['weapon', 'ammo', 'armor', 'shield'],
    overcomes: 'adamantine',
    summary: 'Weapons ignore hardness under 20; armor gives DR 1/— (light), 2/— (medium) or 3/— (heavy).',
  },
  'cold-iron': {
    name: 'Cold iron',
    hardness: 10,
    hpPerInch: 30,
    weight: 1,
    masterwork: false,
    for: ['weapon', 'ammo'],
    overcomes: 'cold iron',
    summary: 'Twice the price; the first enhancement costs 2,000 gp more. Overcomes DR/cold iron (fey, demons).',
  },
  darkwood: {
    name: 'Darkwood',
    hardness: 5,
    hpPerInch: 10,
    weight: 0.5,
    masterwork: true,
    for: ['weapon', 'ammo', 'shield'],
    summary: 'Wooden items only: half weight, +10 gp per pound of the normal weight; shields have a check penalty 2 lower.',
  },
  dragonhide: {
    name: 'Dragonhide',
    hardness: 10,
    hpPerInch: 10,
    weight: 1,
    masterwork: true,
    for: ['armor', 'shield'],
    summary: 'Twice the price of masterwork armor of its type; not metal, so druids can wear it.',
  },
  mithral: {
    name: 'Mithral',
    hardness: 15,
    hpPerInch: 30,
    weight: 0.5,
    masterwork: true,
    for: ['weapon', 'ammo', 'armor', 'shield'],
    overcomes: 'silver',
    summary: 'Half weight; armor counts one category lighter, max Dex +2, check penalty 3 lower, spell failure 10% lower.',
  },
  silver: {
    name: 'Alchemical silver',
    hardness: 8,
    hpPerInch: 10,
    weight: 1,
    masterwork: false,
    for: ['weapon', 'ammo'],
    overcomes: 'silver',
    summary: '−1 damage (minimum 1). Overcomes DR/silver (lycanthropes, devils).',
  },
};

export const MATERIAL_IDS = Object.keys(MATERIALS) as Exclude<MaterialId, ''>[];

/** Materials an item of this kind can be made of. */
export const materialsFor = (what: 'weapon' | 'ammo' | 'armor' | 'shield') => MATERIAL_IDS.filter((id) => MATERIALS[id].for.includes(what));

const material = (id: MaterialId | undefined) => (id ? MATERIALS[id] : undefined);

/** Masterwork surcharge: +300 gp on a weapon, +150 gp on armor or a shield, +6 gp per piece of ammunition. */
export const MWK_COST: Record<GearKind, number> = { weapon: 300, armor: 150, ammo: 6 };
/** Enhancement surcharge: bonus² × this (weapons 2,000 gp; armor and shields 1,000 gp; ammunition per piece, the weapon cost for 50). */
export const ENHANCEMENT_COST: Record<GearKind, number> = { weapon: 2000, armor: 1000, ammo: 2000 / 50 };

/** What pricing needs to know about an item. */
export interface Priced {
  price: number;
  masterwork: boolean;
  enhancement: number;
  material?: MaterialId;
  /** Normal (non-material) weight of one, in lb: darkwood and mithral weapons are priced by it. */
  weight?: number;
  /** Armor: light, medium or heavy (adamantine and mithral price by it); a shield's own category for shields. */
  category?: string;
  /** Armor piece kind; shields price differently. */
  armorKind?: 'armor' | 'shield';
  /** Weapons: alchemical silver prices by it. */
  handedness?: Handedness;
  /** Special abilities priced as extra enhancement (flaming +1, holy +2): their bonuses added up. */
  specialBonus?: number;
  /** Special abilities with a flat price (glamered 2,700 gp): their prices added up. */
  specialPrice?: number;
}

/** Magic and special-material gear is always masterwork. */
export const isMasterwork = (g: Pick<Priced, 'masterwork' | 'enhancement' | 'material'>) => g.masterwork || g.enhancement > 0 || !!material(g.material)?.masterwork;

/** "light" / "medium" / "heavy" from a free-text armor category. */
export function armorWeight(category = ''): 'light' | 'medium' | 'heavy' | null {
  const m = category.toLowerCase().match(/\b(light|medium|heavy)\b/);
  return m ? (m[1] as 'light' | 'medium' | 'heavy') : null;
}

const ADAMANTINE_ARMOR = { light: 5000, medium: 10000, heavy: 15000 };
const MITHRAL_ARMOR = { light: 1000, medium: 4000, heavy: 9000 };
const SILVER_WEAPON = { light: 20, 'one-handed': 90, 'two-handed': 180 };

/** Full value in gp: plain price, masterwork, enhancement and special material (masterwork counted once). */
export function itemValue(g: Priced, kind: GearKind): number {
  const enh = Math.max(0, g.enhancement);
  // Special abilities count as extra enhancement for the price (a +1 flaming sword is priced as +2), or cost a flat amount.
  const priceBonus = enh + Math.max(0, g.specialBonus ?? 0);
  const enhCost = priceBonus * priceBonus * ENHANCEMENT_COST[kind] + Math.max(0, g.specialPrice ?? 0) / (kind === 'ammo' ? 50 : 1);
  const mwk = isMasterwork(g) ? MWK_COST[kind] : 0;
  const shield = kind === 'armor' && g.armorKind === 'shield';
  const cat = armorWeight(g.category);
  const lb = Math.max(0, g.weight ?? 0);
  let v: number;
  switch (g.material) {
    case 'adamantine':
      // Masterwork included. The SRD gives no shield price, so shields are priced as masterwork only.
      if (kind === 'weapon') v = g.price + 3000;
      else if (kind === 'ammo') v = g.price + 60;
      else v = g.price + (!shield && cat ? ADAMANTINE_ARMOR[cat] : MWK_COST.armor);
      break;
    case 'cold-iron':
      v = (kind === 'armor' ? g.price : 2 * g.price) + mwk + (kind !== 'armor' && enh > 0 ? 2000 / (kind === 'ammo' ? 50 : 1) : 0);
      break;
    case 'darkwood':
      // +10 gp a pound on the masterwork item.
      v = g.price + mwk + 10 * lb;
      break;
    case 'dragonhide':
      v = 2 * (g.price + MWK_COST.armor);
      break;
    case 'mithral':
      // Masterwork included: armor by category, shields +1,000, anything else +500 gp a pound.
      if (kind === 'armor') v = g.price + (shield ? 1000 : cat ? MITHRAL_ARMOR[cat] : 1000);
      else v = g.price + 500 * lb;
      break;
    case 'silver':
      v = g.price + mwk + (kind === 'ammo' ? 2 : kind === 'weapon' ? (SILVER_WEAPON[g.handedness as keyof typeof SILVER_WEAPON] ?? 90) : 0);
      break;
    default:
      v = g.price + mwk;
  }
  return Math.round((v + enhCost) * 100) / 100;
}

/** The plain price that gives the full value `total` (typing a total into the gp field); works for doubling materials too. */
export function plainPriceFor(total: number, g: Priced, kind: GearKind): number {
  const base = itemValue({ ...g, price: 0 }, kind);
  const perGp = itemValue({ ...g, price: 1 }, kind) - base;
  return Math.max(0, Math.round(((total - base) / (perGp || 1)) * 100) / 100);
}

/** Weight of one after the material (mithral and darkwood halve it). */
export const materialWeight = (g: { weight: number; material?: MaterialId }) => g.weight * (material(g.material)?.weight ?? 1);

/** How much lower the check penalty is: mithral 3, a darkwood shield 2, otherwise 1 for masterwork. */
export function acpReduction(a: { masterwork: boolean; enhancement: number; material?: MaterialId; kind?: 'armor' | 'shield' }): number {
  if (a.material === 'mithral') return 3;
  if (a.material === 'darkwood' && a.kind === 'shield') return 2;
  return isMasterwork(a) ? 1 : 0;
}

/** Armor after its material: max Dex, spell failure, the category used for speed and limits, and damage reduction. */
export function armorAfterMaterial(a: { maxDex: number | null; spellFailure: number; category: string; kind: 'armor' | 'shield'; material?: MaterialId }) {
  const mithral = a.material === 'mithral';
  const cat = armorWeight(a.category);
  const lighter = mithral && a.kind === 'armor' && cat && cat !== 'light' ? (cat === 'heavy' ? 'medium' : 'light') : null;
  return {
    maxDex: a.maxDex !== null && mithral ? a.maxDex + 2 : a.maxDex,
    spellFailure: mithral ? Math.max(0, a.spellFailure - 10) : a.spellFailure,
    /** Category for speed and other limits (mithral: one lighter). Proficiency keeps the real one. */
    category: lighter ? a.category.replace(/\b(medium|heavy)\b/i, lighter) : a.category,
    /** Adamantine armor's DR (0 for anything else). */
    dr: a.material === 'adamantine' && a.kind === 'armor' && cat ? { light: 1, medium: 2, heavy: 3 }[cat] : 0,
  };
}

/** Damage change from the material: alchemical silver −1 (the minimum 1 damage is left to the table). */
export const materialDamage = (m: MaterialId | undefined) => (m === 'silver' ? -1 : 0);

/** Picker options for an item kind: none, then the materials it can be made of. */
export const materialOptions = (what: 'weapon' | 'ammo' | 'armor' | 'shield') => [
  { value: '' as MaterialId, label: 'Ordinary' },
  ...materialsFor(what).map((id) => ({ value: id as MaterialId, label: MATERIALS[id].name, title: MATERIALS[id].summary })),
];
