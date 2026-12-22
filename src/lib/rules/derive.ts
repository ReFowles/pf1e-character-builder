import {
  ABILITIES,
  SAVES,
  type Ability,
  type ArmorPiece,
  type Character,
  type ClassDef,
  type Item,
  type Save,
  type SkillEntry,
  type Size,
} from '../model/types';
import { slug } from '../slug';
import { hasFeat } from './featBonuses';
import { pointBuy } from './pointBuy';
import { gestaltConflicts, levelClassIds, classProgression } from './gestalt';
import { BonusSet, bonus, stack, type Bonus, type Total } from './bonuses';
import { findCondition } from './conditions';
import { tryEvaluate, type Vars } from './expr';
import { abilityMod, round2 } from './math';
import { compositeBow, effectiveAcp, gearValue, isMasterwork } from './gear';
import { MATERIALS, armorAfterMaterial, materialDamage, materialWeight } from './materials';
import { armorDurability, weaponDurability, type Durability } from './durability';
import { BACKGROUND_RANKS_PER_LEVEL, SKILL_BY_KEY, isBackgroundSkill, isClassSkill, subtypeKey, type SkillDef } from './skills';
import { SPELL_TABLE_BY_ID } from './spellTables';
import { scaleDice } from './dice';
import { flurries as flurriesFor, unarmedStrike, type Flurry, type UnarmedDerived } from './unarmed';
import { formatNotation, parseNotation } from '../dice/notation';
import { ABILITY_INCREASE_TIERS, PATH_HP, mythicPowerMax, surgeDie } from './mythic';
import { addFractions, formatFraction, parseFraction } from './fraction';
import { carriedItems, unitValue, unitWeight, wornItems } from './items';
import { hasSpecial } from './specials';
import { macroAvailable, macroEffects } from './itemMacros';
import {
  COINS_PER_LB,
  LOAD_PENALTIES,
  SAVE_ABILITY,
  SIZE_MODS,
  bonusSpells,
  carryingCapacity,
  coinCount,
  coinsToGp,
  scaleCapacity,
  shiftSize,
  iteratives,
  loadFor,
  reducedSpeed,
  xpForNextLevel,
  type Capacity,
  type Load,
} from './tables';

export interface AbilityDerived {
  score: number;
  mod: number;
  tempScore: number;
  tempMod: number;
  hasTemp: boolean;
  breakdown: Total;
}

export interface SkillDerived {
  def: SkillDef;
  label: string;
  total: number;
  classSkill: boolean;
  background: boolean;
  unusable: boolean;
  breakdown: Total;
  extraDice: RollExtra[];
  notes: NoteDerived[];
}

export interface NoteDerived {
  key: string;
  text: string;
  source: string;
  origin?: 'macro';
}

export interface RollExtra {
  label: string;
  notation: string;
}

export interface WeaponDerived {
  attacks: number[];
  damageDice: string;
  extraAttacks: number;
  baseDice: string;
  unarmed: UnarmedDerived | null;
  flurries: { name: string; source: string; attacks: number[]; penalty: number }[];
  damageBonus: number;
  attackBreakdown: Total;
  damageBreakdown: Total;
  extraDamage: { notation: string; type: string; macro?: string }[];
  attackDice: RollExtra[];
  value: number;
  weight: number;
  overcomes: string;
  durability: Durability | null;
  critRange: number;
  crit: string;
}

export interface ArmorDerived {
  checkPenalty: number;
  value: number;
  weight: number;
  maxDex: number | null;
  spellFailure: number;
  category: string;
  dr: number;
  durability: Durability;
}

export interface GearTotals {
  weapons: number;
  armor: number;
  items: number;
  coins: number;
  total: number;
}

export interface SpellcastingDerived {
  casterLevel: number;
  abilityMod: number;
  concentration: number;
  concentrationBreakdown: Total;
  dcs: number[];
  slots: (number | null)[];
  base: (number | null)[];
  known: (number | null)[];
  bonus: number[];
  domain: number[];
  prepared: number[];
  domainPrepared: number[];
  spellPen: number;
  spellPenBreakdown: Total;
}

export interface FcbSummary {
  hp: number;
  skill: number;
  other: { label: string; amount: string; value: number }[];
}

export interface Derived {
  castingLevels: Record<string, number>;
  level: number;
  classLevels: Record<string, number>;
  xpNext: number | null;
  gestaltConflicts: string[];
  abilities: Record<Ability, AbilityDerived>;
  mods: Record<Ability, number>;
  bab: number;
  attack: { melee: Total; ranged: Total };
  attackDice: { melee: RollExtra[]; ranged: RollExtra[] };
  cmb: Total;
  cmd: Total;
  cmdFlatFooted: number;
  init: Total;
  saves: Record<Save, Total>;
  saveDice: Record<Save, RollExtra[]>;
  baseSaves: Record<Save, number>;
  ac: { normal: Total; touch: Total; flatFooted: Total };
  naturalArmor: Total;
  concealment: { total: number; sources: { source: string; value: number }[] };
  maxDex: number | null;
  acp: number;
  spellFailure: number;
  speed: { base: number; encumbered: boolean; reduced: number; reason: string };
  hp: { max: Total; current: number; perLevel: number[] };
  skills: Record<string, SkillDerived>;
  skillRanks: { spent: number; available: number; breakdown: Total; background: { spent: number; available: number; breakdown: Total } | null };
  classSkills: Set<string>;
  weapons: Record<string, WeaponDerived>;
  extraAttacks: { melee: number; ranged: number };
  flurries: Flurry[];
  armor: Record<string, ArmorDerived>;
  weight: GearTotals;
  wealth: GearTotals;
  fcb: FcbSummary;
  abilityIncreases: { expected: number; used: number };
  pointBuy: { spent: number; remaining: number; costs: Record<Ability, number> };
  mythic: { tier: number; effectiveTier: number; paragon: boolean; powerMax: number; surgeDie: string; hp: number } | null;
  capacity: Capacity;
  effectiveSize: Size;
  sizeSteps: number;
  load: Load;
  spellcasting: Record<string, SpellcastingDerived>;
  resources: Record<string, number>;
  uses: Record<string, number>;
  sourcedBonuses: Bonus[];
  craftBonuses: Bonus[];
  vars: Vars;
  macroErrors: Record<string, true>;
  conditionNotes: string[];
  armorDr: number;
  situational: NoteDerived[];
  notes: {
    ac: NoteDerived[];
    cmb: NoteDerived[];
    cmd: NoteDerived[];
    init: NoteDerived[];
    attack: { melee: NoteDerived[]; ranged: NoteDerived[] };
    saves: Record<Save, NoteDerived[]>;
    casting: NoteDerived[];
  };
}

const CMD_AC_TYPES = new Set([
  'circumstance',
  'deflection',
  'dodge',
  'insight',
  'luck',
  'morale',
  'profane',
  'sacred',
]);

export function skillLabel(def: SkillDef, entry: SkillEntry): string {
  return def.multi ? `${def.name}${entry.subtype ? ` (${entry.subtype})` : ''}` : def.name;
}

function isEncumberingArmor(category: string) {
  return /medium|heavy/i.test(category);
}

export function derive(c: Character): Derived {
  const classById = new Map<string, ClassDef>(c.classes.map((k) => [k.id, k]));
  const classLevels: Record<string, number> = Object.fromEntries(c.classes.map((k) => [k.id, 0]));
  const levelClasses = c.levels.map((l) => levelClassIds(c, l));
  for (const ids of levelClasses) for (const id of ids) if (id in classLevels) classLevels[id]++;
  const castingLevels: Record<string, number> = { ...classLevels };
  c.levels.forEach((l, i) => {
    for (const id of l.spellAdvance ?? []) if (id in castingLevels && !levelClasses[i].includes(id)) castingLevels[id]++;
  });
  const level = c.levels.length;
  const progression = classProgression(c, classById);
  const bab = progression.bab;
  const favored = new Set(c.favoredClassIds);
  const favoredLevels = c.levels.filter((_, i) => levelClasses[i].some((id) => favored.has(id)));
  const fcbHp = favoredLevels.filter((l) => l.fcb.kind === 'hp').length;
  const fcbSkill = favoredLevels.filter((l) => l.fcb.kind === 'skill').length;

  const set = new BonusSet();
  for (const a of ABILITIES) {
    const s = c.abilities[a];
    set.add(
      { key: `ability.${a}`, value: s.racial, type: 'racial', source: 'Racial' },
      { key: `ability.${a}`, value: s.level, type: 'untyped', source: 'Level' },
      { key: `ability.${a}`, value: s.temp, type: 'untyped', source: 'Temporary', temp: true },
    );
  }
  for (const type of c.abilityColumns) {
    for (const a of ABILITIES) set.add({ key: `ability.${a}`, value: Number(c.abilities[a].extra[type]) || 0, type, source: type === 'untyped' ? 'Misc' : type[0].toUpperCase() + type.slice(1) });
  }
  set.add(...c.bonuses.map((b) => ({ ...b, source: b.source || 'Misc' })));
  for (const it of wornItems(c.items)) set.add(...it.effects.filter((e) => !e.activated && !e.suppressed).map((e) => ({ key: e.key, value: e.value, type: e.type, source: it.name || 'Item', origin: 'item' as const })));
  if (hasFeat(c.feats, 'Toughness')) set.add({ key: 'hp.max', value: Math.max(3, level), type: 'untyped', source: 'Toughness' });

  const mythicOn = c.mythic.enabled && c.mythic.tier > 0;
  const tier = mythicOn ? Math.min(10, c.mythic.tier) : 0;
  const effectiveTier = mythicOn ? tier + (c.mythic.paragon ? 2 : 0) : 0;
  const mythicHp = mythicOn && c.mythic.path ? PATH_HP[c.mythic.path] * tier : 0;
  if (mythicOn) {
    ABILITY_INCREASE_TIERS.forEach((t, i) => {
      const a = c.mythic.abilityIncreases[i];
      if (a && tier >= t) set.add({ key: `ability.${a}`, value: 2, type: 'untyped', source: `Mythic tier ${t}` });
    });
    set.add(
      { key: 'hp.max', value: mythicHp, type: 'untyped', source: 'Mythic path' },
      { key: 'init', value: tier >= 2 ? effectiveTier : 0, type: 'untyped', source: 'Amazing Initiative' },
    );
  }

  const equipped = c.armor.filter((a) => a.equipped && !a.notCarried);
  const armorBroken = new Map(c.armor.map((a) => [a.id, armorDurability(a).broken]));
  const acpOf = (a: ArmorPiece) => effectiveAcp(a) * (armorBroken.get(a.id) ? 2 : 1);
  for (const a of equipped) {
    const key = a.kind === 'shield' ? 'ac.shield' : 'ac.armor';
    const name = a.name || (a.kind === 'shield' ? 'Shield' : 'Armor');
    const half = armorBroken.get(a.id) ? (n: number) => Math.floor(n / 2) : (n: number) => n;
    const broken = armorBroken.get(a.id) ? ' (broken)' : '';
    set.add(
      { key, value: half(a.acBonus), type: a.kind === 'shield' ? 'shield' : 'armor', source: `${name}${broken}` },
      { key, value: half(a.enhancement), type: 'enhancement', source: `${name} enhancement${broken}` },
    );
  }
  for (const a of equipped) {
    if (a.nonProficient && acpOf(a)) {
      set.add({ key: 'attack', value: acpOf(a), type: 'untyped', source: `${a.name || 'Armor'} (not proficient)` });
    }
  }
  set.add({ key: 'ac.natural', value: c.naturalArmor, type: 'natural', source: 'Natural armor' });

  let loseDex = false;
  const conditionNotes: string[] = [];
  for (const label of c.conditions) {
    const def = findCondition(label);
    if (!def) continue;
    loseDex ||= !!def.loseDex;
    conditionNotes.push(`${def.name}: ${def.summary}`);
    set.add(
      ...def.effects.map((e) => ({
        key: e.key,
        value: e.value,
        type: e.type ?? ('untyped' as const),
        source: def.name,
        temp: true,
      })),
    );
  }

  const scoreOf = (a: Ability, withTemp: boolean): Total => {
    const parts = set.list([`ability.${a}`], (b) => withTemp || !b.temp);
    return stack([bonus(`ability.${a}`, c.abilities[a].base, 'Base'), ...parts]);
  };

  const classVars: Vars = {};
  for (const k of c.classes) {
    const name = slug(k.name);
    if (name) {
      classVars[`class.${name}.level`] = classLevels[k.id];
      classVars[`class.${name}.casterlevel`] = castingLevels[k.id];
    }
  }
  const makeVars = (): Vars => {
    const v: Vars = { level, bab, hd: level, cl: 0, ...classVars };
    for (const a of ABILITIES) {
      const score = scoreOf(a, true).total;
      v[a] = score;
      v[`${a}.mod`] = abilityMod(score);
    }
    return v;
  };

  const preVars = makeVars();
  const firstBlock = c.spellcasting[0];
  if (firstBlock) preVars.cl = (firstBlock.classId ? (castingLevels[firstBlock.classId] ?? 0) : firstBlock.casterLevel) + firstBlock.casterLevelMisc;
  const macroErrors: Record<string, true> = {};
  const activeMacros = c.macros.filter((m) => m.active && macroAvailable(c, m));
  const macroVars: Vars = {};
  for (const m of c.macros) {
    const id = macroSlug(m);
    if (id) macroVars[`macro.${id}.dice`] = 0;
  }
  for (const m of activeMacros) {
    const id = macroSlug(m);
    if (!id) continue;
    for (const x of m.damageDice) macroVars[`macro.${id}.dice`] += Math.max(0, Math.trunc(tryEvaluate(x.count, { ...preVars, ...macroVars }, 0)));
  }
  Object.assign(preVars, macroVars);
  const macroDice: (RollExtra & { type: string; applies: string })[] = [];
  for (const m of activeMacros) {
    for (const x of m.damageDice) {
      const count = Math.trunc(tryEvaluate(x.count, preVars, NaN));
      const flat = x.bonus.trim() ? Math.trunc(tryEvaluate(x.bonus, preVars, NaN)) : 0;
      if (Number.isNaN(count) || Number.isNaN(flat)) {
        macroErrors[x.id] = true;
        continue;
      }
      const dice = count > 0 && x.sides >= 2 ? [{ count, sides: x.sides, sign: 1 as const }] : [];
      if (!dice.length && !flat) continue;
      macroDice.push({ notation: formatNotation({ dice, modifier: flat }), type: x.type.trim(), label: m.name, applies: x.applies });
    }
    for (const e of macroEffects(c, m)) {
      const value = tryEvaluate(e.value, preVars, NaN);
      if (Number.isNaN(value)) {
        macroErrors[e.id] = true;
        continue;
      }
      set.add({ key: e.key, value: Math.trunc(value), type: e.type, source: m.name, temp: true, origin: 'macro' });
    }
  }
  const situational: NoteDerived[] = [
    ...c.situational.filter((n) => n.text.trim()).map(({ key, text, source }) => ({ key, text, source })),
    ...activeMacros.flatMap((m) => m.situational.filter((n) => n.text.trim()).map(({ key, text }) => ({ key, text, source: m.name, origin: 'macro' as const }))),
  ];
  const notesFor = (keys: string[]) => situational.filter((n) => keys.includes(n.key));

  const diceFor = (targets: string[]): RollExtra[] =>
    macroDice.filter((x) => targets.includes(x.applies)).map(({ label, notation }) => ({ label, notation }));

  const sizeSteps = set.total(['size.steps']).total;
  const effectiveSize = shiftSize(c.info.size, sizeSteps);
  const size = SIZE_MODS[effectiveSize];
  const sizeSource = sizeSteps ? `Size (${effectiveSize})` : 'Size';
  set.add(
    { key: 'ac', value: size.ac, type: 'size', source: sizeSource },
    { key: 'attack', value: size.ac, type: 'size', source: sizeSource },
    { key: 'cmb', value: size.cm, type: 'size', source: sizeSource },
    { key: 'cmd', value: size.cm, type: 'size', source: sizeSource },
    { key: 'skill.fly', value: size.fly, type: 'size', source: sizeSource },
    { key: 'skill.stealth', value: size.stealth, type: 'size', source: sizeSource },
  );

  const abilities = {} as Record<Ability, AbilityDerived>;
  const mods = {} as Record<Ability, number>;
  for (const a of ABILITIES) {
    const perm = scoreOf(a, false);
    const temp = scoreOf(a, true);
    abilities[a] = {
      score: perm.total,
      mod: abilityMod(perm.total),
      tempScore: temp.total,
      tempMod: abilityMod(temp.total),
      hasTemp: temp.total !== perm.total,
      breakdown: temp,
    };
    mods[a] = abilityMod(temp.total);
  }
  const vars = { ...makeVars(), ...macroVars };

  const otherFcb = new Map<string, ReturnType<typeof parseFraction>>();
  for (const l of favoredLevels) {
    if (l.fcb.kind !== 'other' || !l.fcb.label.trim()) continue;
    const label = l.fcb.label.trim();
    otherFcb.set(label, addFractions(otherFcb.get(label) ?? { n: 0, d: 1 }, parseFraction(l.fcb.amount || '1')));
  }
  const fcb: FcbSummary = {
    hp: fcbHp,
    skill: fcbSkill,
    other: [...otherFcb].map(([label, f]) => ({ label, amount: formatFraction(f), value: Math.floor(f.n / f.d) })),
  };

  const carried = carriedItems(c.items);
  const weight: GearTotals = {
    weapons: c.weapons.filter((w) => !w.notCarried).reduce((s, w) => s + materialWeight(w) * w.quantity, 0),
    armor: c.armor.filter((a) => !a.notCarried).reduce((s, a) => s + materialWeight(a) * a.quantity, 0),
    items: carried.reduce((s, i) => s + unitWeight(i) * i.quantity, 0),
    coins: coinWeight(c),
    total: 0,
  };
  weight.total = round2(
    weight.weapons + weight.armor + weight.items + weight.coins,
  );
  const wealth: GearTotals = {
    weapons: c.weapons.reduce((s, w) => s + gearValue(w, 'weapon') * w.quantity, 0),
    armor: c.armor.reduce((s, a) => s + gearValue(a, 'armor') * a.quantity, 0),
    items: c.items.reduce((s, i) => s + unitValue(i) * i.quantity, 0),
    coins: coinsToGp(c.currency.carried) + c.currency.locations.reduce((s, l) => s + coinsToGp(l.coins), 0),
    total: 0,
  };
  wealth.total = round2(wealth.weapons + wealth.armor + wealth.items + wealth.coins);
  const capacityMult = Math.max(1, ...set.list(['capacity.mult']).map((b) => b.value));
  const capacity = scaleCapacity(carryingCapacity(abilities.str.tempScore, effectiveSize), capacityMult);
  const load = loadFor(weight.total, capacity);
  const loadPen = LOAD_PENALTIES[load];

  const afterMaterial = new Map(equipped.map((a) => [a.id, armorAfterMaterial(a)]));
  const armorMaxDex = equipped
    .map((a) => afterMaterial.get(a.id)!.maxDex)
    .filter((d): d is number => d !== null && Number.isFinite(d));
  if (loadPen.maxDex !== null) armorMaxDex.push(loadPen.maxDex);
  const maxDex = armorMaxDex.length ? Math.min(...armorMaxDex) : null;
  const armorAcp = equipped.reduce((s, a) => s + acpOf(a), 0);
  const acp = Math.min(armorAcp, loadPen.acp);
  const spellFailure = equipped.reduce((s, a) => s + afterMaterial.get(a.id)!.spellFailure, 0);

  const heavyArmor = equipped.filter((a) => a.kind === 'armor' && isEncumberingArmor(afterMaterial.get(a.id)!.category));
  const encumbered = load !== 'light' || heavyArmor.length > 0;
  const speedBonus = set.total(['speed']).total;
  const speedBase = c.speeds.base + speedBonus;
  const reduced = reducedSpeed(speedBase);
  const speed = {
    base: encumbered ? (c.speeds.armored ? c.speeds.armored + speedBonus : reduced) : speedBase,
    encumbered,
    reduced,
    reason: [...heavyArmor.map((a) => `${a.name || 'Armor'} (${a.category.trim()})`), ...(load !== 'light' ? [`${load} load`] : [])].join(', '),
  };

  const dexToAc = maxDex === null ? mods.dex : Math.min(mods.dex, maxDex);
  const dexPart = bonus('ac', loseDex ? Math.min(dexToAc, 0) : dexToAc, 'Dex');
  const naturalArmor = set.total(['ac.natural']);
  const subtotal = (key: string, type: 'armor' | 'shield' | 'natural', label: string) => {
    const t = key === 'ac.natural' ? naturalArmor : set.total([key]);
    const named = t.parts.filter((p) => p.applied);
    const source = named.length === 1 ? named[0].source : `${label} (${named.map((p) => fmtSigned(p.value)).join(' ')})`;
    return t.total ? [{ key: 'ac', value: t.total, type, source }] : [];
  };
  const acBonuses = [
    ...subtotal('ac.armor', 'armor', 'Armor'),
    ...subtotal('ac.shield', 'shield', 'Shield'),
    ...subtotal('ac.natural', 'natural', 'Natural armor'),
    ...set.list(['ac']),
  ].filter((b) => !(loseDex && b.type === 'dodge' && b.value > 0));
  const touchTypes = new Set(['armor', 'shield', 'natural']);
  const ten = bonus('ac', 10, 'Base');
  const ac = {
    normal: stack([ten, dexPart, ...acBonuses]),
    touch: stack([ten, dexPart, ...acBonuses.filter((b) => !touchTypes.has(b.type))]),
    flatFooted: stack([ten, bonus('ac', Math.min(dexPart.value, 0), 'Dex'), ...acBonuses.filter((b) => !(b.type === 'dodge' && b.value > 0))]),
  };

  const concealmentSources = [
    { source: 'Base', value: c.concealment },
    ...set.list(['concealment']).map((b) => ({ source: b.source, value: b.value })),
  ].filter((x) => x.value > 0);
  const concealment = { total: Math.min(100, Math.max(0, ...concealmentSources.map((x) => x.value))), sources: concealmentSources };

  const saves = {} as Record<Save, Total>;
  const saveDice = {} as Record<Save, RollExtra[]>;
  for (const s of SAVES) {
    saveDice[s] = diceFor(['save', `save.${s}`]);
    const classBase = progression.saves[s];
    saves[s] = stack([
      bonus(`save.${s}`, classBase, 'Class'),
      bonus(`save.${s}`, mods[SAVE_ABILITY[s]], SAVE_ABILITY[s].toUpperCase()),
      ...set.list(['save', `save.${s}`]),
    ]);
  }

  const babPart = bonus('attack', bab, 'BAB');
  const attack = {
    melee: stack([babPart, bonus('attack', mods.str, 'STR'), ...set.list(['attack', 'attack.melee'])]),
    ranged: stack([
      babPart,
      bonus('attack', mods.dex, 'DEX'),
      ...set.list(['attack', 'attack.ranged']),
    ]),
  };
  const smallSize = ['fine', 'diminutive', 'tiny'].includes(effectiveSize);
  const cmbAbility: Ability = smallSize ? 'dex' : 'str';
  const cmb = stack([
    bonus('cmb', bab, 'BAB'),
    bonus('cmb', mods[cmbAbility], cmbAbility.toUpperCase()),
    ...set.list(['cmb']),
  ]);
  const cmdAcParts = acBonuses.filter((b) => b.value < 0 || CMD_AC_TYPES.has(b.type));
  const cmd = stack([
    bonus('cmd', 10, 'Base'),
    bonus('cmd', bab, 'BAB'),
    bonus('cmd', mods.str, 'STR'),
    bonus('cmd', loseDex ? Math.min(mods.dex, 0) : mods.dex, 'DEX'),
    ...set.list(['cmd']),
    ...cmdAcParts.filter((b) => b.type !== 'size'),
  ]);
  const cmdFlatFooted =
    cmd.total -
    Math.max(loseDex ? 0 : mods.dex, 0) -
    cmd.parts.filter((p) => p.applied && p.type === 'dodge' && p.value > 0).reduce((s, p) => s + p.value, 0);

  const init = stack([bonus('init', mods.dex, 'DEX'), ...set.list(['init'])]);

  const highest = (key: string) => Math.max(0, ...set.list([key]).map((b) => Math.trunc(b.value)));
  const extraAttacks = { melee: highest('attack.extra') + highest('attack.extra.melee'), ranged: highest('attack.extra') + highest('attack.extra.ranged') };
  const weapons: Record<string, WeaponDerived> = {};
  const unarmed = unarmedStrike(c, classLevels);
  const flurries = flurriesFor(c, classLevels, bab);
  for (const w of c.weapons) {
    const baseDice = w.unarmed && !w.damage.trim() ? unarmed.dice : w.damage;
    const keys = ['attack', `attack.${w.kind}`];
    const durability = weaponDurability(w);
    const broken = durability?.broken ? -2 : 0;
    const bow = w.strRating !== null ? compositeBow(w.strRating, mods.str) : null;
    const attackBreakdown = stack([
      babPart,
      bonus('attack', mods[w.attackAbility], w.attackAbility.toUpperCase()),
      { key: 'attack', value: w.enhancement || (isMasterwork(w) ? 1 : 0), type: 'enhancement', source: w.enhancement ? 'Enhancement' : 'Masterwork' },
      bonus('attack', w.attackMisc, 'Misc'),
      bonus('attack', w.nonProficient ? -4 : 0, 'Not proficient'),
      bonus('attack', bow?.attack ?? 0, `Str below the bow's +${w.strRating} rating`),
      bonus('attack', broken, 'Broken'),
      ...set.list(keys),
    ]);
    const offset = attackBreakdown.total - bab;
    const dmgMod = bow ? bow.damage : w.damageAbility === 'none' ? 0 : Math.floor(mods[w.damageAbility] * w.damageMultiplier);
    const damageBreakdown = stack([
      bonus('damage', dmgMod, bow ? `STR (bow rated +${w.strRating})` : w.damageAbility === 'none' ? 'No ability' : `${w.damageAbility.toUpperCase()}${w.damageMultiplier !== 1 ? ` (×${w.damageMultiplier})` : ''}`),
      { key: 'damage', value: w.enhancement, type: 'enhancement', source: 'Enhancement' },
      bonus('damage', w.damageMisc, 'Misc'),
      bonus('damage', materialDamage(w.material), 'Alchemical silver'),
      bonus('damage', broken, 'Broken'),
      ...set.list(['damage', `damage.${w.kind}`]),
    ]);
    const damageBonus = damageBreakdown.total;
    weapons[w.id] = {
      attacks: iteratives(bab, extraAttacks[w.kind]).map((b) => b + offset),
      extraAttacks: extraAttacks[w.kind],
      damageDice: scaleDice(baseDice, sizeSteps),
      baseDice,
      unarmed: w.unarmed ? unarmed : null,
      flurries: w.flurry ? flurries.map((f) => ({ ...f, attacks: [...Array(extraAttacks[w.kind]).fill(f.attacks[0]), ...f.attacks].map((b) => b + offset) })) : [],
      damageBonus,
      attackBreakdown,
      damageBreakdown,
      extraDamage: [
        ...w.extraDamage.flatMap((x) => {
          const n = x.active ? parseNotation(x.dice) : null;
          return n ? [{ notation: formatNotation(n), type: x.type.trim() }] : [];
        }),
        ...macroDice
          .filter((x) => x.applies === 'all' || x.applies === w.kind || x.applies === `weapon:${w.id}`)
          .map(({ notation, type, label }) => ({ notation, type, macro: label })),
      ],
      attackDice: diceFor(['attack', `attack.${w.kind}`]),
      value: gearValue(w, 'weapon'),
      weight: materialWeight(w),
      overcomes: (w.material && MATERIALS[w.material]?.overcomes) || '',
      durability,
      critRange: durability?.broken ? 20 : hasSpecial(w.specials, 'keen') ? 21 - 2 * (21 - w.critRange) : w.critRange,
      crit: durability?.broken ? '×2' : w.crit,
    };
  }
  const armor: Record<string, ArmorDerived> = {};
  for (const a of c.armor) armor[a.id] = { checkPenalty: acpOf(a), value: gearValue(a, 'armor'), weight: materialWeight(a), ...armorAfterMaterial(a), durability: armorDurability(a) };
  const armorDr = Math.max(0, ...equipped.map((a) => afterMaterial.get(a.id)!.dr));

  const best = (i: number, pick: (k: ClassDef) => number) =>
    Math.max(0, ...levelClasses[i].map((id) => classById.get(id)).filter((k): k is ClassDef => !!k).map(pick));
  const perLevel = c.levels.map((l, i) => {
    const hd = best(i, (k) => k.hd);
    const roll = i === 0 && c.maxHpFirstLevel ? hd : l.hpRoll;
    return Math.max(1, roll + mods.con);
  });
  const hpMax = stack([
    bonus('hp.max', perLevel.reduce((s, n) => s + n, 0), 'Hit dice + CON'),
    bonus('hp.max', fcbHp, 'Favored class'),
    ...set.list(['hp.max']),
  ]);
  const hp = {
    max: hpMax,
    current: hpMax.total + c.hp.temp - c.hp.damage,
    perLevel,
  };

  const classSkills = new Set(c.classes.flatMap((k) => k.classSkills));
  const skills: Record<string, SkillDerived> = {};
  let spentOther = 0;
  let spentBackground = 0;
  for (const e of c.skills) {
    const def = SKILL_BY_KEY[e.skill];
    if (!def || (def.backgroundOnly && !c.backgroundSkills)) continue;
    const background = c.backgroundSkills && isBackgroundSkill(e.skill, e.subtype);
    if (background) spentBackground += e.ranks;
    else spentOther += e.ranks;
    const cs = e.classSkill ?? isClassSkill(classSkills, e.skill, e.subtype);
    const keys = ['skills', `skills.${def.ability}`, `skill.${e.skill}`];
    if (e.subtype) keys.push(`skill.${e.skill}.${subtypeKey(e.subtype)}`);
    const breakdown = stack([
      bonus('skill', e.ranks, 'Ranks'),
      bonus('skill', mods[def.ability], def.ability.toUpperCase()),
      bonus('skill', cs && e.ranks > 0 ? 3 : 0, 'Class skill'),
      bonus('skill', def.acp ? acp : 0, 'Armor check'),
      bonus('skill', e.misc, 'Misc'),
      ...set.list(keys),
    ]);
    skills[e.id] = {
      def,
      label: skillLabel(def, e),
      total: breakdown.total,
      classSkill: cs,
      background,
      unusable: def.trainedOnly && e.ranks <= 0,
      breakdown,
      extraDice: diceFor(keys),
      notes: notesFor(keys),
    };
  }
  const intMod = abilities.int.mod;
  const ranksBreakdown = stack([
    bonus('skillRanks', c.levels.reduce((s, _, i) => s + Math.max(1, best(i, (k) => k.skillRanks) + intMod), 0), 'Class + INT per level'),
    bonus('skillRanks', fcbSkill, 'Favored class'),
    ...set.list(['skillRanks']),
  ]);
  const backgroundBreakdown = stack([
    bonus('skillRanks.background', BACKGROUND_RANKS_PER_LEVEL * c.levels.length, `Background skills (${BACKGROUND_RANKS_PER_LEVEL} per level)`),
    ...set.list(['skillRanks.background']),
  ]);
  const backgroundRanks = c.backgroundSkills ? Math.max(0, backgroundBreakdown.total) : 0;
  const skillRanks: Derived['skillRanks'] = {
    spent: spentOther + Math.max(0, spentBackground - backgroundRanks),
    available: ranksBreakdown.total,
    breakdown: ranksBreakdown,
    background: c.backgroundSkills ? { spent: Math.min(spentBackground, backgroundRanks), available: backgroundRanks, breakdown: backgroundBreakdown } : null,
  };

  const spellcasting: Record<string, SpellcastingDerived> = {};
  for (const b of c.spellcasting) {
    const mod = mods[b.ability];
    const classLevel = b.classId ? (castingLevels[b.classId] ?? 0) : 0;
    const casterLevel = (b.classId ? classLevel : b.casterLevel) + b.casterLevelMisc + set.total(['cl']).total;
    const tableLevel = b.classId ? classLevel : casterLevel;
    const dcBonus = set.total(['spell.dc']).total;
    const table = SPELL_TABLE_BY_ID[b.table];
    const tableRow = (rows: (number | null)[][] | undefined) =>
      rows && tableLevel > 0 ? rows[Math.min(tableLevel, 20) - 1] : undefined;
    const baseSlots = table
      ? (tableRow(table.perDay) ?? Array(10).fill(null))
      : b.slots.map((s, lvl) => (s === null && (b.slotsMisc[lvl] ?? 0) > 0 ? 0 : s));
    const known = (table ? tableRow(table.known) : undefined) ?? b.known;
    const misc = b.slotsMisc;
    const bonusSlots = baseSlots.map((s, lvl) => (s === null ? 0 : bonusSpells(mod, lvl)));
    const domain = baseSlots.map((s, lvl) => (b.domainSlot && lvl > 0 && s !== null ? 1 : 0));
    const preparedAt = (lvl: number, isDomain: boolean) =>
      b.spells.filter((sp) => sp.level === lvl && !!sp.domain === isDomain).reduce((s, sp) => s + sp.prepared, 0);
    const concentrationBreakdown = stack([
      bonus('concentration', casterLevel, 'Caster level'),
      bonus('concentration', mod, b.ability.toUpperCase()),
      bonus('concentration', b.concentrationMisc, 'Misc'),
      ...set.list(['concentration']),
    ]);
    const spellPenBreakdown = stack([bonus('spell.pen', casterLevel, 'Caster level'), bonus('spell.pen', b.spellPenMisc, 'Misc'), ...set.list(['spell.pen'])]);
    spellcasting[b.id] = {
      casterLevel,
      abilityMod: mod,
      concentration: concentrationBreakdown.total,
      concentrationBreakdown,
      dcs: baseSlots.map((_, lvl) => 10 + lvl + mod + dcBonus),
      slots: baseSlots.map((s, lvl) => (s === null ? null : s + bonusSlots[lvl] + (misc[lvl] ?? 0))),
      base: baseSlots,
      known,
      bonus: bonusSlots,
      domain,
      prepared: baseSlots.map((_, lvl) => preparedAt(lvl, false)),
      domainPrepared: baseSlots.map((_, lvl) => preparedAt(lvl, true)),
      spellPen: spellPenBreakdown.total,
      spellPenBreakdown,
    };
  }
  const firstCl = Object.values(spellcasting)[0]?.casterLevel;
  if (firstCl !== undefined) vars.cl = firstCl;

  const resources: Record<string, number> = {};
  for (const r of c.resources) resources[r.id] = Math.floor(tryEvaluate(r.maxExpr, vars, r.max));
  const uses: Record<string, number> = {};
  for (const a of c.specialAbilities)
    for (const u of a.uses) uses[u.id] = Math.floor(tryEvaluate(u.maxExpr, vars, u.max));

  return {
    level,
    classLevels,
    castingLevels,
    xpNext: xpForNextLevel(c.xp.track, level),
    gestaltConflicts: gestaltConflicts(c),
    abilities,
    mods,
    bab,
    attack,
    attackDice: { melee: diceFor(['attack', 'attack.melee']), ranged: diceFor(['attack', 'attack.ranged']) },
    cmb,
    cmd,
    cmdFlatFooted,
    init,
    saves,
    saveDice,
    baseSaves: progression.saves,
    ac,
    naturalArmor,
    concealment,
    maxDex,
    acp,
    spellFailure,
    speed,
    hp,
    skills,
    skillRanks,
    classSkills,
    weapons,
    extraAttacks,
    flurries,
    armor,
    weight,
    wealth,
    fcb,
    abilityIncreases: { expected: Math.floor(level / 4), used: ABILITIES.reduce((s, a) => s + c.abilities[a].level, 0) },
    pointBuy: pointBuy(c),
    mythic: mythicOn
      ? { tier, effectiveTier, paragon: c.mythic.paragon, powerMax: mythicPowerMax(tier), surgeDie: surgeDie(tier, c.mythic.surgeUpgrades), hp: mythicHp }
      : null,
    capacity,
    effectiveSize,
    sizeSteps,
    load,
    spellcasting,
    resources,
    uses,
    vars,
    macroErrors,
    sourcedBonuses: set.all().filter((b) => b.origin),
    craftBonuses: set.list(['craft.check']),
    conditionNotes,
    armorDr,
    situational,
    notes: {
      ac: notesFor(['ac', 'ac.armor', 'ac.shield', 'ac.natural']),
      cmb: notesFor(['cmb']),
      cmd: notesFor(['cmd']),
      init: notesFor(['init']),
      attack: { melee: notesFor(['attack', 'attack.melee']), ranged: notesFor(['attack', 'attack.ranged']) },
      saves: Object.fromEntries(SAVES.map((s) => [s, notesFor(['save', `save.${s}`])])) as Record<Save, NoteDerived[]>,
      casting: notesFor(['cl', 'spell.pen', 'concentration', 'spell.dc']),
    },
  };
}

export const macroSlug = (m: { libraryId?: string; name: string }) => m.libraryId || slug(m.name);

const fmtSigned = (n: number) => (n < 0 ? `${n}` : `+${n}`);

function coinWeight(c: Character): number {
  const coins = coinCount(c.currency.carried) + c.currency.locations.filter((l) => !l.weightless).reduce((s, l) => s + coinCount(l.coins), 0);
  return round2(coins / COINS_PER_LB);
}
