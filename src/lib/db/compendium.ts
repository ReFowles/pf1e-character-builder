// One shape for every kind of rules entry, so the compendium search in Settings can
// list and show spells, feats, traits, items, classes, races and the rest the same way.
import type { DbKind } from './index';
import { searchByName } from './index';
import type { DbArchetype, DbBuff, DbClass, DbClassFeature, DbCompanion, DbData, DbEvolution, DbFeat, DbItem, DbRace, DbSpell, DbTrait } from './types';

export const COMPENDIUM_KINDS: { kind: DbKind; label: string; one: string }[] = [
  { kind: 'spells', label: 'Spells', one: 'Spell' },
  { kind: 'feats', label: 'Feats', one: 'Feat' },
  { kind: 'traits', label: 'Traits', one: 'Trait' },
  { kind: 'items', label: 'Items', one: 'Item' },
  { kind: 'classes', label: 'Classes', one: 'Class' },
  { kind: 'archetypes', label: 'Archetypes', one: 'Archetype' },
  { kind: 'races', label: 'Races', one: 'Race' },
  { kind: 'buffs', label: 'Buffs', one: 'Buff' },
  { kind: 'companions', label: 'Companions', one: 'Companion' },
  { kind: 'evolutions', label: 'Evolutions', one: 'Evolution' },
];

export interface CompendiumEntry {
  kind: DbKind;
  /** "Spell", "Feat", "Class feature"… */
  label: string;
  name: string;
  /** One line under the name: school and level, tags, price. */
  meta: string;
  summary: string;
  /** Labelled facts shown as a list (Range, Duration, Price). */
  facts: [label: string, value: string][];
  /** The full text. */
  text: string;
  /** Named parts listed under the text (a class's features, a race's traits). */
  parts: { name: string; text: string }[];
  source: string;
}

const join = (...xs: (string | number | false | null | undefined)[]) => xs.filter((x) => x !== '' && x !== false && x != null).join(' · ');
const facts = (...rows: [string, string | number | null | undefined][]) => rows.filter(([, v]) => v !== '' && v != null).map(([k, v]) => [k, String(v)] as [string, string]);
const signed = (n: number) => (n >= 0 ? `+${n}` : String(n));
const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const base = (kind: DbKind, label: string, name: string): CompendiumEntry => ({ kind, label, name, meta: '', summary: '', facts: [], text: '', parts: [], source: '' });

const spell = (s: DbSpell): CompendiumEntry => ({
  ...base('spells', 'Spell', s.name),
  meta: join(cap(s.school), Object.entries(s.levels).map(([k, v]) => `${k} ${v}`).join(', ')),
  summary: s.summary,
  facts: facts(['Casting time', s.castingTime], ['Components', s.components], ['Range', s.range], ['Target', s.target], ['Duration', s.duration], ['Saving throw', s.save], ['Spell resistance', s.sr]),
  text: s.description,
  source: s.source,
});
const feat = (f: DbFeat): CompendiumEntry => ({
  ...base('feats', 'Feat', f.name),
  meta: f.tags.join(', '),
  summary: f.summary,
  facts: facts(['Uses', f.uses ? `${f.uses.max} per ${f.uses.per}` : '']),
  text: f.description,
  source: f.source,
});
const trait = (t: DbTrait): CompendiumEntry => ({
  ...base('traits', t.category === 'drawback' ? 'Drawback' : 'Trait', t.name),
  meta: join(cap(t.category), t.tags.join(', ')),
  summary: t.summary,
  text: t.description,
  source: t.source,
});
const item = (i: DbItem): CompendiumEntry => ({
  ...base('items', 'Item', i.name),
  meta: join(cap(i.category), i.slot, i.price, i.weight ? `${i.weight} lb` : ''),
  summary: i.summary,
  facts: facts(
    ['Damage', i.weapon?.damage],
    ['Critical', i.weapon?.crit],
    ['Range', i.weapon?.range],
    ['Type', i.weapon?.type],
    ['Armor bonus', i.armor ? signed(i.armor.ac) : ''],
    ['Max Dex', i.armor?.maxDex],
    ['Check penalty', i.armor?.acp],
    ['Spell failure', i.armor ? `${i.armor.asf}%` : ''],
    ['Aura', i.aura ? join(i.aura.school, i.aura.cl ? `CL ${i.aura.cl}` : '') : ''],
    ['Charges', i.charges],
  ),
  text: i.description,
  source: i.source,
});
const featureParts = (features: DbClassFeature[]) => features.map((f) => ({ name: `${f.name} (level ${f.levels.join(', ')})`, text: f.summary || f.description }));
const klass = (k: DbClass): CompendiumEntry => ({
  ...base('classes', k.kind === 'prestige' ? 'Prestige class' : 'Class', k.name),
  meta: join(`d${k.hd}`, `${k.bab} BAB`, `good ${k.goodSaves.join(', ') || 'no'} saves`, `${k.skillRanks} + Int ranks`),
  summary: k.summary,
  facts: facts(['Class skills', k.classSkills.join(', ')], ['Casting', k.casting ? join(k.casting.type, k.casting.progression, k.castingAbility) : '']),
  parts: featureParts(k.features),
  source: k.source,
});
const feature = (f: DbClassFeature, parent: string, kind: 'classes' | 'archetypes'): CompendiumEntry => ({
  ...base(kind, kind === 'classes' ? 'Class feature' : 'Archetype feature', f.name),
  meta: join(parent, `level ${f.levels.join(', ')}`),
  summary: f.summary,
  facts: facts(['Uses', f.uses ? `${f.uses.max} per ${f.uses.per}` : '']),
  text: f.description || f.summary,
});
const archetype = (a: DbArchetype): CompendiumEntry => ({
  ...base('archetypes', 'Archetype', a.name),
  meta: cap(a.classId),
  summary: a.summary,
  parts: a.features.map((f) => ({ name: `${f.name} (level ${f.levels.join(', ')})${f.replaces.length ? `, replaces ${f.replaces.map((r) => r.name).join(', ')}` : ''}`, text: f.summary || f.description })),
  source: a.source,
});
const race = (r: DbRace): CompendiumEntry => ({
  ...base('races', 'Race', r.name),
  meta: join(r.type, cap(r.size)),
  summary: r.summary,
  facts: facts(
    ['Ability scores', Object.entries(r.abilities).map(([k, v]) => `${signed(v ?? 0)} ${cap(k)}`).join(', ') || (r.flexible ? '+2 to one ability score' : '')],
    ['Speed', Object.entries(r.speeds).map(([k, v]) => `${k} ${v} ft`).join(', ')],
    ['Darkvision', r.darkvision ? `${r.darkvision} ft` : ''],
    ['Languages', r.languages.join(', ')],
  ),
  parts: [...r.traits.map((t) => ({ name: t.name, text: t.text })), ...(r.alternates ?? []).map((t) => ({ name: `${t.name} (alternate${t.replaces.length ? `, replaces ${t.replaces.join(', ')}` : ''})`, text: t.text }))],
  source: r.source,
});
const buff = (b: DbBuff): CompendiumEntry => ({
  ...base('buffs', 'Buff', b.name),
  meta: join(cap(b.category), b.duration),
  summary: b.summary,
  facts: facts(['Effects', b.effects.map((e) => `${e.value} ${e.type} ${e.key}`).join('; ')], ['Situational', b.situational.map((s) => s.text).join('; ')], ['Also', b.extra.join('; ')]),
  source: b.source,
});
const companion = (x: DbCompanion): CompendiumEntry => ({
  ...base('companions', x.kind === 'familiar' ? 'Familiar' : 'Animal companion', x.name),
  meta: join(cap(x.size), x.speed),
  facts: facts(
    ['Abilities', Object.entries(x.abilities).map(([k, v]) => `${cap(k)} ${v}`).join(', ')],
    ['Natural armor', signed(x.naturalArmor)],
    ['Attacks', x.attacks.map((a) => `${a.name} ${a.damage}${a.secondary ? ' (secondary)' : ''}`).join(', ')],
    ['Senses', x.senses],
    ['Special', x.special.join(', ')],
    ['Advancement', x.advancement],
  ),
  source: x.source,
});
const evolution = (e: DbEvolution): CompendiumEntry => ({
  ...base('evolutions', 'Evolution', e.name),
  meta: `${e.cost} point${e.cost === 1 ? '' : 's'}`,
  summary: e.summary,
  text: e.description,
  source: e.source,
});

/** Every entry of one data file in the shared shape. Class and archetype features are listed on their own too. */
export function compendiumEntries<K extends DbKind>(kind: K, data: DbData[K]): CompendiumEntry[] {
  switch (kind) {
    case 'spells':
      return (data as DbSpell[]).map(spell);
    case 'feats':
      return (data as DbFeat[]).map(feat);
    case 'traits':
      return (data as DbTrait[]).map(trait);
    case 'items':
      return (data as DbItem[]).map(item);
    case 'classes':
      return (data as DbClass[]).flatMap((k) => [klass(k), ...k.features.map((f) => feature(f, k.name, 'classes'))]);
    case 'archetypes':
      return (data as DbArchetype[]).flatMap((a) => [archetype(a), ...a.features.map((f) => feature(f, `${a.name} (${a.classId})`, 'archetypes'))]);
    case 'races':
      return (data as DbRace[]).map(race);
    case 'buffs':
      return (data as DbBuff[]).map(buff);
    case 'companions':
      return (data as DbCompanion[]).map(companion);
    case 'evolutions':
      return (data as DbEvolution[]).map(evolution);
  }
  return [];
}

/** Search several kinds at once by name: the best matches across all of them, whole entries before their features. */
export function searchCompendium(sets: CompendiumEntry[][], query: string, limit = 60): CompendiumEntry[] {
  const hits = sets.flatMap((entries) => searchByName(entries, query, limit));
  const ranked = searchByName(hits, query, hits.length);
  const isPart = (e: CompendiumEntry) => (e.label.endsWith('feature') ? 1 : 0);
  // searchByName sorts stably by match quality; within equal quality, features follow whole entries.
  return ranked
    .map((e, i) => ({ e, i }))
    .sort((a, b) => isPart(a.e) - isPart(b.e) || a.i - b.i)
    .slice(0, limit)
    .map((x) => x.e);
}
