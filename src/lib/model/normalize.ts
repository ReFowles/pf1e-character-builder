import { SCHEMA_VERSION, make, newCharacter } from './defaults';
import { migrate } from './migrate';
import { derive } from '../rules/derive';
import type { Character } from './types';

type Plain = Record<string, unknown>;

const isPlain = (v: unknown): v is Plain =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

// Item factories for array collections, keyed by path. Imported rows are
// merged over a fresh item so missing fields get defaults.
const ITEM_FACTORIES: Record<string, () => unknown> = {
  classes: make.classDef,
  levels: () => make.level(),
  skills: () => make.skill(),
  bonuses: make.bonus,
  situational: () => make.situationalNote(),
  weapons: make.weapon,
  'weapons.extraDamage': make.extraDamage,
  'weapons.specials': () => make.special(),
  armor: () => make.armor(),
  'armor.specials': () => make.special(),
  resistances: make.resistance,
  resources: make.resource,
  specialAbilities: make.specialAbility,
  'specialAbilities.uses': make.useCounter,
  'specialAbilities.costs': () => make.poolCost(),
  macros: make.macro,
  'macros.effects': make.macroEffect,
  'macros.damageDice': make.macroDice,
  'macros.situational': () => make.situationalNote(),
  traits: () => make.trait(),
  feats: () => make.feat(),
  classAbilities: () => make.classAbility(),
  items: make.item,
  'items.effects': make.itemEffect,
  'currency.locations': make.coinLocation,
  'crafting.steps': () => make.craftStep(),
  'crafting.projects': () => make.craftProject(),
  spellcasting: make.spellcasting,
  'speeds.other': () => make.otherSpeed(),
  senses: () => make.sense(),
  'mythic.feats': () => make.mythicEntry(),
  'mythic.pathAbilities': () => make.mythicEntry(),
  'mythic.spells': () => make.mythicEntry(),
  'spellcasting.spells': () => make.spell(),
  companions: () => make.companion(),
  'companions.attacks': make.companionAttack,
  'companions.skills': () => make.companionSkill(),
  'companions.archetypes': () => make.companionArchetype(),
  'companions.archetypes.features': () => make.companionArchetypeFeature(),
  'companions.eidolon.evolutions': make.evolution,
};

function merge(def: unknown, val: unknown, path: string): unknown {
  if (val === undefined) return def;
  if (isPlain(def)) {
    if (!isPlain(val)) return def;
    const out: Plain = {};
    // Keep unknown keys too, so open-ended maps (ui.sections) survive.
    for (const k of new Set([...Object.keys(def), ...Object.keys(val)])) {
      out[k] = merge(def[k], val[k], path ? `${path}.${k}` : k);
    }
    return out;
  }
  if (Array.isArray(def)) {
    if (!Array.isArray(val)) return def;
    const factory = ITEM_FACTORIES[path];
    return factory ? val.map((v) => merge(factory(), v, path)) : val;
  }
  if (def === null || def === undefined) return val;
  // Primitive: keep the incoming value only if it has the same type.
  return typeof val === typeof def ? val : def;
}

/** Bring any stored or imported data up to the current Character shape. */
export function normalize(raw: unknown): Character {
  const data = migrate(isPlain(raw) ? raw : {});
  const merged = merge(newCharacter(), data, '') as Character;
  merged.schemaVersion = SCHEMA_VERSION;
  resolveLegacyResources(merged);
  pruneTextSizes(merged);
  return merged;
}

/** Drop saved textarea heights for items that no longer exist ("<section>:<itemId>:<field>"). */
function pruneTextSizes(c: Character) {
  const ids = new Set<string>();
  const walk = (v: unknown) => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (isPlain(v)) {
      if (typeof v.id === 'string') ids.add(v.id);
      Object.values(v).forEach(walk);
    }
  };
  walk(c);
  for (const k of Object.keys(c.ui.textSizes)) {
    const parts = k.split(':');
    if (parts.length === 3 && !ids.has(parts[1])) delete c.ui.textSizes[k];
  }
}

/** Resources migrated from "uses left" with a formula max: spent = resolved max − left. */
function resolveLegacyResources(c: Character) {
  type Legacy = Character['resources'][number] & { legacyCurrent?: number };
  const pending = (c.resources as Legacy[]).filter((r) => typeof r.legacyCurrent === 'number');
  if (!pending.length) return;
  const max = derive(c).resources;
  for (const r of pending) {
    r.used = Math.max(0, (max[r.id] ?? r.max) - (r.legacyCurrent ?? 0));
    delete r.legacyCurrent;
  }
}
