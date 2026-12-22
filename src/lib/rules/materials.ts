export type MaterialId = '' | 'adamantine' | 'cold-iron' | 'darkwood' | 'dragonhide' | 'mithral' | 'silver';
export type GearKind = 'weapon' | 'armor' | 'ammo';
export type Handedness = '' | 'light' | 'one-handed' | 'two-handed' | 'ranged';

export interface Material {
  name: string;
  hardness: number;
  hpPerInch: number;
  weight: number;
  masterwork: boolean;
  for: ('weapon' | 'ammo' | 'armor' | 'shield')[];
  overcomes?: string;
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

export const materialsFor = (what: 'weapon' | 'ammo' | 'armor' | 'shield') => MATERIAL_IDS.filter((id) => MATERIALS[id].for.includes(what));

const material = (id: MaterialId | undefined) => (id ? MATERIALS[id] : undefined);

export const MWK_COST: Record<GearKind, number> = { weapon: 300, armor: 150, ammo: 6 };
export const ENHANCEMENT_COST: Record<GearKind, number> = { weapon: 2000, armor: 1000, ammo: 2000 / 50 };

export interface Priced {
  price: number;
  masterwork: boolean;
  enhancement: number;
  material?: MaterialId;
  weight?: number;
  category?: string;
  armorKind?: 'armor' | 'shield';
  handedness?: Handedness;
  specialBonus?: number;
  specialPrice?: number;
}

export const isMasterwork = (g: Pick<Priced, 'masterwork' | 'enhancement' | 'material'>) => g.masterwork || g.enhancement > 0 || !!material(g.material)?.masterwork;

export function armorWeight(category = ''): 'light' | 'medium' | 'heavy' | null {
  const m = category.toLowerCase().match(/\b(light|medium|heavy)\b/);
  return m ? (m[1] as 'light' | 'medium' | 'heavy') : null;
}

const ADAMANTINE_ARMOR = { light: 5000, medium: 10000, heavy: 15000 };
const MITHRAL_ARMOR = { light: 1000, medium: 4000, heavy: 9000 };
const SILVER_WEAPON = { light: 20, 'one-handed': 90, 'two-handed': 180 };

export function itemValue(g: Priced, kind: GearKind): number {
  const enh = Math.max(0, g.enhancement);
  const priceBonus = enh + Math.max(0, g.specialBonus ?? 0);
  const enhCost = priceBonus * priceBonus * ENHANCEMENT_COST[kind] + Math.max(0, g.specialPrice ?? 0) / (kind === 'ammo' ? 50 : 1);
  const mwk = isMasterwork(g) ? MWK_COST[kind] : 0;
  const shield = kind === 'armor' && g.armorKind === 'shield';
  const cat = armorWeight(g.category);
  const lb = Math.max(0, g.weight ?? 0);
  let v: number;
  switch (g.material) {
    case 'adamantine':
      if (kind === 'weapon') v = g.price + 3000;
      else if (kind === 'ammo') v = g.price + 60;
      else v = g.price + (!shield && cat ? ADAMANTINE_ARMOR[cat] : MWK_COST.armor);
      break;
    case 'cold-iron':
      v = (kind === 'armor' ? g.price : 2 * g.price) + mwk + (kind !== 'armor' && enh > 0 ? 2000 / (kind === 'ammo' ? 50 : 1) : 0);
      break;
    case 'darkwood':
      v = g.price + mwk + 10 * lb;
      break;
    case 'dragonhide':
      v = 2 * (g.price + MWK_COST.armor);
      break;
    case 'mithral':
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

export function plainPriceFor(total: number, g: Priced, kind: GearKind): number {
  const base = itemValue({ ...g, price: 0 }, kind);
  const perGp = itemValue({ ...g, price: 1 }, kind) - base;
  return Math.max(0, Math.round(((total - base) / (perGp || 1)) * 100) / 100);
}

export const materialWeight = (g: { weight: number; material?: MaterialId }) => g.weight * (material(g.material)?.weight ?? 1);

export function acpReduction(a: { masterwork: boolean; enhancement: number; material?: MaterialId; kind?: 'armor' | 'shield' }): number {
  if (a.material === 'mithral') return 3;
  if (a.material === 'darkwood' && a.kind === 'shield') return 2;
  return isMasterwork(a) ? 1 : 0;
}

export function armorAfterMaterial(a: { maxDex: number | null; spellFailure: number; category: string; kind: 'armor' | 'shield'; material?: MaterialId }) {
  const mithral = a.material === 'mithral';
  const cat = armorWeight(a.category);
  const lighter = mithral && a.kind === 'armor' && cat && cat !== 'light' ? (cat === 'heavy' ? 'medium' : 'light') : null;
  return {
    maxDex: a.maxDex !== null && mithral ? a.maxDex + 2 : a.maxDex,
    spellFailure: mithral ? Math.max(0, a.spellFailure - 10) : a.spellFailure,
    category: lighter ? a.category.replace(/\b(medium|heavy)\b/i, lighter) : a.category,
    dr: a.material === 'adamantine' && a.kind === 'armor' && cat ? { light: 1, medium: 2, heavy: 3 }[cat] : 0,
  };
}

export const materialDamage = (m: MaterialId | undefined) => (m === 'silver' ? -1 : 0);

export const materialOptions = (what: 'weapon' | 'ammo' | 'armor' | 'shield') => [
  { value: '' as MaterialId, label: 'Ordinary' },
  ...materialsFor(what).map((id) => ({ value: id as MaterialId, label: MATERIALS[id].name, title: MATERIALS[id].summary })),
];
