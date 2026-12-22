import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { parse } from 'yaml';
import type { DbAltRaceTrait, DbArchetype, DbBuff, DbArchetypeFeature, DbClass, DbClassFeature, DbCompanion, DbEvolution, DbFeat, DbItem, DbRace, DbRaceTrait, DbSpell, DbTrait } from '../../src/lib/db/types.ts';
import { ABILITIES, BONUS_TYPES, SAVES } from '../../src/lib/model/types.ts';
import { parseSpellLikes } from '../../src/lib/rules/spellLikes.ts';
import { POOL_FEATURES, translateBuffFormula, translateFormula, usePeriod } from '../../src/lib/rules/usesFormula.ts';
import { slug } from '../../src/lib/slug.ts';
import { archetypeFeatureName, baseName, boldParagraphs, extractTables, featureKey, featureLevels, prestigeTable, replacements, specialKey } from './progression.ts';

const BONUS_TYPE_SET: Set<string> = new Set(BONUS_TYPES);

const { values: opts, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    content: { type: 'string' },
    archetypes: { type: 'string' },
    'ogl-content': { type: 'string' },
    'ogl-archetypes': { type: 'string' },
    only: { type: 'string' },
  },
});
const only = opts.only ? new Set(opts.only.split(',').map((s) => s.trim())) : null;
const root = positionals[0];
if (!root) throw new Error('usage: node scripts/import-data/foundry-pf1.ts <packs-dir> [--content <dir>] [--archetypes <dir>]');
const out = 'public/data';
mkdirSync(out, { recursive: true });

type Doc = { _id?: string; name: string; type: string; system: Record<string, any>; items?: Doc[] };

function* walk(dir: string): Generator<string> {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) yield* walk(p);
    else if (f.endsWith('.yaml') && !f.startsWith('_')) yield p;
  }
}

function load(pack: string, base = root): Doc[] {
  const docs: Doc[] = [];
  if (only && !existsSync(join(base, pack))) return docs;
  for (const file of walk(join(base, pack))) {
    const d = parse(readFileSync(file, 'utf8')) as Doc;
    if (d?.name && d.system) docs.push(d);
  }
  return docs;
}

const fallbacks: Record<string, number> = {};
const fallback = (what: string) => (fallbacks[what] = (fallbacks[what] ?? 0) + 1);

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', times: '×', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', frac12: '½' };

function text(html: unknown, max = 1500): string {
  if (typeof html !== 'string') return '';
  let s = html
    .replace(/\r/g, '')
    .replace(/\[\[[^\]]*?\[([^\]]+)\]\]\]/g, '$1')
    .replace(/@\w+\[[^\]]*\]\{([^}]*)\}/g, '$1')
    .replace(/@\w+\[([^\]]*)\]/g, '$1')
    .replace(/<\/?(p|li|h\d|tr|div)(\s[^>]*)?>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&(#\d+|\w+);/g, (m, e) => (e[0] === '#' ? String.fromCharCode(Number(e.slice(1))) : (ENTITIES[e] ?? m)))
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
  if (s.length > max) s = s.slice(0, max).replace(/\s+\S*$/, '') + '…';
  return s;
}

const firstSentence = (s: string) => (s.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? s.split('\n')[0]).trim();

const source = (sys: Record<string, any>) => (sys.sources ?? []).map((x: any) => x.id + (x.pages ? ` p${x.pages}` : '')).join(', ');
const firstAction = (sys: Record<string, any>) => Object.values(sys.actions ?? {})[0] as Record<string, any> | undefined;

const RANGE: Record<string, string> = { close: 'close', medium: 'medium', long: 'long', touch: 'touch', personal: 'personal', melee: 'melee', reach: 'reach', unlimited: 'unlimited', seeText: 'see text' };
function range(r: any): string {
  if (!r?.units) return '';
  if (RANGE[r.units]) return RANGE[r.units];
  return [r.value, r.units].filter(Boolean).join(' ');
}

const DURATION: Record<string, string> = { inst: 'instantaneous', perm: 'permanent', spec: 'see text', seeText: 'see text', turn: 'turn', round: 'round', minute: 'minute', hour: 'hour', day: 'day', month: 'month', year: 'year' };
function duration(d: any): string {
  if (!d?.units) return '';
  const unit = DURATION[d.units] ?? d.units;
  const v = String(d.value ?? '').trim();
  if (!v) return unit;
  if (d.units === 'spec' || d.units === 'seeText') return v;
  const perLevel = v.replace(/@cl/g, 'level').replace(/\s+/g, ' ');
  if (perLevel === 'level') return `1 ${unit}/level`;
  const scaled = perLevel.match(/^(\d+)\s*\*\s*level$/);
  if (scaled) return `${scaled[1]} ${unit}s/level`;
  if (/level/.test(perLevel)) return `${perLevel} ${unit}s`;
  return `${v} ${unit}${v === '1' ? '' : 's'}`;
}

const SCHOOLS: Record<string, string> = { abj: 'abjuration', con: 'conjuration', div: 'divination', enc: 'enchantment', evo: 'evocation', ill: 'illusion', nec: 'necromancy', trs: 'transmutation', uni: 'universal' };

const spells: DbSpell[] = load('spells').map((d) => {
  const s = d.system;
  const a = firstAction(s) ?? {};
  const comp = s.components ?? {};
  const components = [comp.verbal && 'V', comp.somatic && 'S', comp.material && 'M', comp.focus && 'F', comp.divineFocus && 'DF'].filter(Boolean).join(', ');
  return {
    name: d.name,
    school: SCHOOLS[s.school] ?? s.school ?? '',
    levels: { ...(s.learnedAt?.class ?? {}) },
    components,
    castingTime: [a.activation?.cost, a.activation?.type].filter(Boolean).join(' '),
    range: range(a.range),
    target: a.target?.value ?? a.effect ?? a.area ?? '',
    duration: duration(a.duration),
    save: a.save?.description ?? (a.save?.type ? `${a.save.type} negates` : 'none'),
    sr: s.sr === false ? 'no' : 'yes',
    summary: text(s.description?.summary, 200),
    description: text(s.description?.value),
    source: source(s),
  };
});

function usesOf(s: Record<string, any>, what: string): DbFeat['uses'] {
  const per = usePeriod(s.uses?.per);
  if (!per) return undefined;
  const raw = String(s.uses?.maxFormula ?? '').trim() || (Number(s.uses?.max) > 0 ? String(s.uses.max) : '');
  const max = translateFormula(raw);
  if (!max) {
    fallback(`${what} uses formula not translated`);
    return undefined;
  }
  return { max, per };
}
const FEAT_USES: Record<string, NonNullable<DbFeat['uses']>> = {
  'Stunning Fist': { max: 'floor(@level / 4)', per: 'day' },
};

function feat(d: Doc): DbFeat {
  const description = text(d.system.description?.value);
  let summary = text(d.system.description?.summary, 200);
  if (!summary) {
    const benefit = description.match(/Benefits?:\s*([^\n]+)/)?.[1];
    summary = text(firstSentence(benefit ?? ''), 200);
  }
  const uses = FEAT_USES[d.name] ?? usesOf(d.system, 'feat');
  return { name: d.name, tags: d.system.tags ?? [], summary, description, source: source(d.system), ...(uses ? { uses } : {}) };
}

const feats: DbFeat[] = [
  ...load('feats').filter((d) => d.system.subType === 'feat' || !d.system.subType),
  ...(opts.content ? load('pf-feats', opts.content).filter((d) => d.type === 'feat') : []),
].map(feat);

function trait(d: Doc): DbTrait {
  const description = text(d.system.description?.value);
  const benefit = description.match(/(?:Benefits?|Effects?):\s*([^\n]+)/)?.[1];
  if (!benefit) fallback('trait summary from its first line');
  return {
    name: d.name,
    category: String(d.system.traitType ?? ''),
    tags: d.system.tags ?? [],
    summary: text(firstSentence(benefit ?? description), 200),
    description,
    source: source(d.system),
  };
}
const traits: DbTrait[] = opts.content ? load('pf-traits', opts.content).filter((d) => d.type === 'feat' && d.system.subType === 'trait').map(trait) : [];

function price(p: any): string {
  if (!p?.base) return '';
  return `${p.base} ${p.unit ?? 'gp'}`;
}

const HAND: Record<string, string> = { light: 'light', '1h': 'one-handed', '2h': 'two-handed', ranged: 'ranged' };
const ARMOR_CAT: Record<string, string> = { lightArmor: 'light', mediumArmor: 'medium', heavyArmor: 'heavy', lightShield: 'light shield', heavyShield: 'heavy shield', towerShield: 'tower', buckler: 'buckler', other: '' };

const dice = (formula: unknown) => String(formula ?? '').replace(/sizeRoll\((\d+),\s*(\d+).*\)/, '$1d$2');

function aura(s: Record<string, any>): DbItem['aura'] {
  const cl = Number(s.cl) || 0;
  const raw = String(s.aura?.school ?? '').trim().toLowerCase();
  const school = SCHOOLS[raw] ?? (raw === 'misc' ? '' : raw);
  return cl > 0 || school ? { school, cl } : undefined;
}

function item(d: Doc): DbItem | null {
  const s = d.system;
  const base: DbItem = {
    name: d.name,
    category: d.type === 'loot' ? (s.subType ?? 'gear') : d.type,
    slot: s.slot && s.slot !== 'slotless' ? s.slot : s.slot === 'slotless' ? 'slotless' : '',
    weight: Number(s.weight?.value ?? 0) || 0,
    price: price(s.price),
    summary: text(s.description?.summary, 200),
    description: text(s.description?.value ?? s.description?.unidentified, 800),
    source: source(s),
  };
  const a = aura(s);
  if (a) base.aura = a;
  if (s.uses?.per === 'charges') {
    const n = Number(String(s.uses.maxFormula ?? s.uses.max ?? '').trim());
    if (n > 0) base.charges = n;
  } else if (s.uses?.per === 'day' || s.uses?.per === 'week') {
    const uses = usesOf(s, 'item');
    if (uses) base.uses = uses;
  }
  if (d.type === 'weapon') {
    const a = firstAction(s) ?? {};
    base.weapon = {
      damage: dice(a.damage?.parts?.[0]?.formula),
      crit: `${a.ability?.critRange && a.ability.critRange < 20 ? `${a.ability.critRange}-20/` : ''}×${a.ability?.critMult ?? 2}`,
      range: Number(a.range?.value) > 0 ? `${a.range.value} ft` : '',
      type: (a.damage?.parts?.[0]?.types ?? []).map((t: string) => t[0].toUpperCase()).join('/'),
      handedness: HAND[s.weaponSubtype] ?? s.weaponSubtype ?? '',
      proficiency: s.subType ?? '',
    };
  }
  if (d.type === 'equipment' && (s.subType === 'armor' || s.subType === 'shield')) {
    const isShield = s.subType === 'shield';
    base.category = isShield ? 'shield' : 'armor';
    base.armor = {
      kind: isShield ? 'shield' : 'armor',
      ac: Number(s.armor.value ?? 0),
      maxDex: s.armor.dex === null || s.armor.dex === undefined || s.armor.dex === '' ? null : Number(s.armor.dex),
      acp: -Math.abs(Number(s.armor.acp ?? 0)),
      asf: Number(s.spellFailure ?? 0),
      category: ARMOR_CAT[s.equipmentSubtype] ?? '',
    };
  } else if (d.type === 'equipment') {
    base.category = 'magic';
  }
  return base;
}

const items: DbItem[] = ['items', 'ultimate-equipment', 'weapons-and-ammo', 'armors-and-shields']
  .flatMap((p) => load(p))
  .map(item)
  .filter((x): x is DbItem => !!x);

const APP_SKILLS = new Set(['acrobatics', 'appraise', 'bluff', 'climb', 'craft', 'diplomacy', 'disableDevice', 'disguise', 'escapeArtist', 'fly', 'handleAnimal', 'heal', 'intimidate', 'knowledge', 'linguistics', 'perception', 'perform', 'profession', 'ride', 'senseMotive', 'sleightOfHand', 'spellcraft', 'stealth', 'survival', 'swim', 'useMagicDevice']);
const SKILL_CODES: Record<string, string> = {
  acr: 'acrobatics', apr: 'appraise', blf: 'bluff', clm: 'climb', crf: 'craft', dev: 'disableDevice', dip: 'diplomacy', dis: 'disguise',
  esc: 'escapeArtist', fly: 'fly', han: 'handleAnimal', hea: 'heal', int: 'intimidate', kar: 'knowledge:arcana', kdu: 'knowledge:dungeoneering',
  ken: 'knowledge:engineering', kge: 'knowledge:geography', khi: 'knowledge:history', klo: 'knowledge:local', kna: 'knowledge:nature',
  kno: 'knowledge:nobility', kpl: 'knowledge:planes', kre: 'knowledge:religion', lin: 'linguistics', per: 'perception', prf: 'perform',
  pro: 'profession', rid: 'ride', sen: 'senseMotive', slt: 'sleightOfHand', spl: 'spellcraft', ste: 'stealth', sur: 'survival', swm: 'swim',
  umd: 'useMagicDevice',
};
const IGNORED_SKILLS = new Set(['artistry', 'lore']);
const unknownSkills = new Set<string>();

function classSkill(code: string): string | null {
  if (SKILL_CODES[code]) return SKILL_CODES[code];
  const [skill, sub] = code.split('.');
  if (APP_SKILLS.has(skill)) return sub ? `${skill}:${slug(sub)}` : skill;
  if (!IGNORED_SKILLS.has(code)) unknownSkills.add(code);
  return null;
}

const BAB: Record<string, DbClass['bab']> = { high: 'full', med: '3/4', low: '1/2' };
const NPC_CLASSES = new Set(['adept', 'aristocrat', 'commoner', 'expert', 'warrior']);

const supplements = (d: Doc): { level: number; id: string }[] =>
  (d.system.links?.supplements ?? [])
    .map((s: any) => ({ level: Number(s.level) || 1, id: String(s.uuid ?? '').split('.').pop() ?? '' }))
    .filter((s: { id: string }) => s.id);

const featureDocs = new Map<string, Doc>();
for (const d of [
  ...load('class-abilities'),
  ...(opts.archetypes ? [...load('pf-arch-features', opts.archetypes), ...load('pf-prestige-features', opts.archetypes)] : []),
])
  if (d._id) featureDocs.set(d._id, d);

const FEATURE_TEXT = 1500;

function linkedFeature(f: Doc, level: number, max: number, archetype = false): DbClassFeature & { id?: string } {
  const name = archetype ? archetypeFeatureName(f.name) : baseName(f.name);
  const { html, tables } = extractTables(String(f.system.description?.value ?? ''));
  const description = text(html, FEATURE_TEXT);
  const uses = usesOf(f.system, 'class feature');
  const pool = uses && POOL_FEATURES.test(name) ? { pool: true as const } : {};
  return { id: f._id, name, ...featureLevels(name, f.system, description, level, max), summary: text(firstSentence(description), 200), description, ...(tables.length ? { tables } : {}), ...(uses ? { uses } : {}), ...pool };
}

function baseFeatures(d: Doc): (DbClassFeature & { id?: string })[] {
  const out: (DbClassFeature & { id?: string })[] = [];
  for (const s of supplements(d)) {
    const f = featureDocs.get(s.id);
    if (!f) {
      fallback('class feature link not found');
      continue;
    }
    out.push(linkedFeature(f, s.level, 20));
  }
  return out.sort((a, b) => a.levels[0] - b.levels[0]);
}

function prestigeFeatures(html: string, rows: ReturnType<typeof prestigeTable>): DbClassFeature[] {
  const described = boldParagraphs(html, (h) => text(h, FEATURE_TEXT));
  const byKey = new Map<string, DbClassFeature>();
  rows.forEach((r, i) => {
    for (const entry of r.special) {
      const key = specialKey(entry);
      if (!key) continue;
      let f = byKey.get(key);
      if (!f) {
        const doc = described.get(key) ?? [...described].find(([k]) => k.startsWith(key) || key.startsWith(k))?.[1];
        const name = doc ? doc.name.replace(/\s*\((?:Ex|Su|Sp)\)/i, '') : entry.replace(/\s+[+−-]?\d+(?:d\d+)?$/, '');
        const description = doc?.text.slice(0, FEATURE_TEXT) ?? '';
        if (!doc) fallback('prestige feature without a description');
        f = { name: name[0].toUpperCase() + name.slice(1), levels: [], labels: [], summary: text(firstSentence(description), 200), description };
        byKey.set(key, f);
      }
      f.levels.push(i + 1);
      f.labels!.push(entry[0].toUpperCase() + entry.slice(1));
    }
  });
  const out = [...byKey.values()];
  for (const f of out) if (f.labels!.every((l) => l.toLowerCase() === f.name.toLowerCase())) delete f.labels;
  return out;
}

function cls(d: Doc, kind: DbClass['kind']): DbClass & { linked?: (DbClassFeature & { id?: string })[] } {
  const s = d.system;
  const saves = SAVES.filter((k) => s.savingThrows?.[k]?.value === 'high');
  const c: DbClass & { linked?: (DbClassFeature & { id?: string })[] } = {
    id: slug(d.name),
    name: d.name,
    kind,
    hd: Number(s.hd ?? 8) || 8,
    bab: BAB[s.bab] ?? '3/4',
    goodSaves: saves,
    skillRanks: Number(s.skillsPerLevel ?? 2) || 2,
    classSkills: [...new Set<string>((s.classSkills ?? []).map(classSkill).filter((x: string | null): x is string => !!x))],
    summary: text(s.description?.summary, 200),
    source: source(s),
    maxLevel: 20,
    features: [],
  };
  if (!BAB[s.bab]) fallback('class bab');
  if (s.casting?.ability) c.castingAbility = s.casting.ability;
  if (s.casting) c.casting = { type: String(s.casting.type ?? ''), progression: String(s.casting.progression ?? ''), spells: String(s.casting.spells ?? '') };
  if (kind === 'prestige') {
    const html = String(s.description?.value ?? '');
    const rows = prestigeTable(html);
    if (rows.length) {
      c.maxLevel = rows.length;
      c.table = rows;
      c.features = prestigeFeatures(html, rows);
    } else fallback('prestige class without a table');
  } else {
    c.linked = baseFeatures(d);
    c.features = c.linked.map(({ id: _, ...f }) => f);
  }
  return c;
}

const classes = [
  ...load('classes')
    .filter((d) => d.type === 'class' && (NPC_CLASSES.has(slug(d.name)) || d.system.subType !== 'npc'))
    .map((d) => cls(d, NPC_CLASSES.has(slug(d.name)) ? 'npc' : /unchained/i.test(d.name) ? 'unchained' : 'base')),
  ...(opts.archetypes ? load('pf-prestige-classes', opts.archetypes).filter((d) => d.type === 'class').map((d) => cls(d, 'prestige')) : []),
];

const ARCHETYPE_TEXT = 1000;
const classByName = new Map(classes.map((c) => [c.name.toLowerCase(), c]));
const std = (...xs: [string, number][]) => xs.map(([name, level]) => ({ id: undefined, name, levels: [level] }));
const COMPANION_BASES: Record<string, { id: string; linked: { id?: string; name: string; levels: number[] }[] }> = {
  familiar: {
    id: 'familiar',
    linked: std(['Alertness', 1], ['Improved evasion', 1], ['Share spells', 1], ['Empathic link', 1], ['Deliver touch spells', 3], ['Speak with master', 5], ['Speak with animals of its kind', 7], ['Spell resistance', 11], ['Scry on familiar', 13]),
  },
  companion: {
    id: 'animal-companion',
    linked: std(['Link', 1], ['Share spells', 1], ['Evasion', 3], ['Devotion', 6], ['Multiattack', 9], ['Improved evasion', 15]),
  },
};
const archetypes: DbArchetype[] = [];
for (const d of opts.archetypes ? load('pf-archetypes', opts.archetypes) : []) {
  if (d.type !== 'feat') continue;
  const className = String(d.system.associations?.classes?.[0] ?? '').toLowerCase();
  const k = classByName.get(className) ?? COMPANION_BASES[className];
  if (!k?.linked) {
    fallback('archetype of a class not in the data');
    continue;
  }
  const base = k.linked.map((f) => ({ id: f.id, name: f.name, levels: f.levels }));
  const features: DbArchetypeFeature[] = [];
  for (const sup of supplements(d)) {
    const f = featureDocs.get(sup.id);
    if (!f) {
      fallback('archetype feature link not found');
      continue;
    }
    const { id: _, ...feature } = linkedFeature(f, sup.level, 20, true);
    feature.description = feature.description.slice(0, ARCHETYPE_TEXT);
    const html = String(f.system.description?.value ?? '');
    const replaces = replacements(html, base);
    const same = base.find((b) => featureKey(b.name) === featureKey(feature.name));
    if (same && !replaces.some((r) => r.name === same.name)) replaces.push({ name: same.name });
    features.push({ ...feature, replaces });
  }
  if (!features.length) continue;
  const name = d.name.match(/\(([^)]+)\)\s*$/)?.[1] ?? d.name;
  archetypes.push({ name, classId: k.id, summary: text(firstSentence(text(d.system.description?.value, 400)), 200), source: source(d.system), features: features.sort((a, b) => a.levels[0] - b.levels[0]) });
}
const classOut: DbClass[] = classes.map(({ linked: _, ...c }) => c);

const SIZES: Record<string, string> = { fine: 'fine', dim: 'diminutive', tiny: 'tiny', sm: 'small', med: 'medium', lg: 'large', huge: 'huge', grg: 'gargantuan', col: 'colossal' };
const SIZE_MOD: Record<string, string> = { '+8': 'fine', '+4': 'diminutive', '+2': 'tiny', '+1': 'small', '+0': 'medium', '-1': 'large', '-2': 'huge', '-4': 'gargantuan', '-8': 'colossal' };
const SENSES: Record<string, string> = { ll: 'low-light vision', dv: 'darkvision', sc: 'scent', ts: 'tremorsense', bs: 'blindsense', bse: 'blindsense', bl: 'blindsight', si: 'see invisibility', sid: 'see in darkness', tr: 'true seeing' };

function notes(d: Doc): { base: string; raw: string; advancement: string } {
  const all = text(d.system.details?.notes?.value, 20000);
  const adv = all.search(/^Advancement\b/m);
  const raw = all.indexOf('RAW INPUT');
  return {
    base: all.slice(0, adv >= 0 ? adv : raw >= 0 ? raw : undefined),
    raw: raw >= 0 ? all.slice(raw + 'RAW INPUT'.length) : all,
    advancement: adv >= 0 ? all.slice(adv) : '',
  };
}

const notedAbility = (s: string, a: string) => Number(s.match(new RegExp(`\\b${a[0].toUpperCase()}${a.slice(1)}\\s*:?\\s*(\\d+)`))?.[1]);

const notedSpeed = (raw: string) => raw.match(/\bSpeed:?\s+(\d+ ft\.?[^\n]*?)(?=\s+(?:Melee|Ranged|Space|Special|Spell|Statistics)\b|\n|$)/)?.[1]?.replace(/\bft\./g, 'ft').replace(/\s*;\s*$/, '').trim();

function speed(d: Doc, raw: string): string {
  const sp = d.system.attributes?.speed;
  if (sp) {
    const parts: string[] = [];
    if (sp.land?.base > 0) parts.push(`${sp.land.base} ft`);
    else {
      const land = notedSpeed(raw)?.match(/^(\d+ ft)/)?.[1];
      if (land) { parts.push(land); fallback('companion land speed from notes'); }
    }
    for (const k of ['fly', 'swim', 'climb', 'burrow']) {
      if (!(sp[k]?.base > 0)) continue;
      parts.push(`${k} ${sp[k].base} ft${k === 'fly' && sp[k].maneuverability ? ` (${sp[k].maneuverability})` : ''}`);
    }
    if (parts.length) return parts.join(', ');
  }
  const m = notedSpeed(raw);
  fallback(m ? 'companion speed from notes' : 'companion speed missing');
  return m ?? '';
}

const naturalDice = (formula: unknown) => dice(formula).replace(/^(\d+d\d+)(?:\+-?\d+)?$/, '$1').replace(/^0d0.*$/, '');

function riders(name: string, footer: unknown[]): string[] {
  const out: string[] = [];
  for (const raw of [name.match(/\((.*)\)/)?.[1], ...footer.map((n: any) => (typeof n === 'string' ? n : n?.text))]) {
    if (typeof raw !== 'string') continue;
    let f = raw.trim();
    const stat = f.match(/^[^()]*[+-]\d+\s*\(([^)]*)\)$/);
    if (stat) f = stat[1].replace(/^\d+d\d+(?:[+-]\d+)?(?:\/\d+-\d+)?\s*/, '');
    f = f.toLowerCase();
    if (!f || /^(reach:|\d)/.test(f)) continue;
    if (!/^(plus|and|or)\b/.test(f)) f = `plus ${f}`;
    if (!out.includes(f)) out.push(f);
  }
  return out;
}

function attacks(d: Doc, base: string, raw: string): DbCompanion['attacks'] {
  const list = (d.items ?? []).filter((i) => i.type === 'attack');
  if (list.length) {
    return list.map((i) => {
      const a = firstAction(i.system) ?? {};
      const lower = i.name.replace(/\s*\(.*\)\s*$/, '').toLowerCase();
      const damage = [naturalDice(a.damage?.parts?.[0]?.formula), ...riders(i.name, a.notes?.footer ?? [])].filter(Boolean).join(' ');
      const count = Number((base || raw).match(new RegExp(`(?<![+\\-\\d])\\b(\\d+) ${lower.replace(/s$/, '')}s?\\b`, 'i'))?.[1]);
      const attack: DbCompanion['attacks'][number] = { name: count > 1 ? `${count} ${lower}` : lower, damage };
      if (i.system.primaryAttack === false || i.system.naturalAttack?.primaryAttack === false) attack.secondary = true;
      return attack;
    });
  }
  const line = base.match(/\bAttacks?[ \t]*:[ \t]*([^\n]+)/)?.[1] ?? raw.match(/\bMelee\s+([^\n]+?)(?=\s+(?:Ranged|Space|Special|Spell|Statistics)\b|\n|$)/)?.[1] ?? '';
  const parsed = [...line.matchAll(/([^,()]+?)\s*(?:[+-]\d+\s*)?\(([^)]*)\)/g)].map((m) => ({ name: m[1].trim().toLowerCase(), damage: m[2].replace(/^(\d+d\d+)[+-]\d+/, '$1').trim() }));
  fallback(parsed.length ? 'companion attacks from notes' : 'companion attacks missing');
  return parsed;
}

function senses(d: Doc): string {
  const s = d.system.traits?.senses ?? {};
  const parts: string[] = [];
  for (const [k, v] of Object.entries<any>(s)) {
    if (k === 'custom' || !v) continue;
    if (!SENSES[k]) { fallback(`unknown sense code ${k}`); continue; }
    if (typeof v === 'object' && !(v.enabled || v.value > 0)) continue;
    parts.push(v?.value > 0 ? `${SENSES[k]} ${v.value} ft` : SENSES[k]);
  }
  if (typeof s.custom === 'string' && s.custom.trim()) parts.push(...s.custom.replace(/;?\s*Perception [+-]\d+.*$/i, '').split(/[;,]\s*/));
  const seen = new Set<string>();
  return parts
    .map((p) => p.replace(/\bft\./g, 'ft').trim().toLowerCase())
    .filter((p) => p && (seen.has(p) ? false : (seen.add(p), true)))
    .join(', ');
}

const splitList = (s: string) => s.split(/,\s*(?![^()]*\))/).map((x) => x.trim()).filter(Boolean);

function special(d: Doc, base: string, raw: string, sensesText: string): string[] {
  const list: string[] = [];
  const grab = (s: string, re: RegExp) => splitList((s.match(re)?.[1] ?? '').replace(/;\s*Languages?\b.*$/i, '')).filter((x) => !/^[A-Z][a-z]+( [A-Z][a-z]+)?[ \t]*:/.test(x));
  list.push(...grab(base, /Special Attacks?[ \t]*:[ \t]*([^\n]*)/), ...grab(base, /Special Qualities[ \t]*:[ \t]*([^\n]*)/));
  list.push(...grab(raw, /\bSpecial Attacks\s+(.+?)(?=\s+(?:Spell-Like|Psychic Magic|Spells|Statistics|Str)\b)/), ...grab(raw, /\bSQ\s+(.+?)(?=\s+(?:Ecology|Description|Environment)\b)/));
  for (const i of d.items ?? []) {
    if (i.type !== 'feat') continue;
    const m = i.name.match(/^(?:Special Quality|Aura|Defensive Ability|Special Attack):\s*(.+)$/i);
    if (m) list.push(m[1]);
  }
  const seen = new Set<string>();
  return list
    .map((x) => x.toLowerCase().replace(/\bft\./g, 'ft').replace(/\.$/, ''))
    .filter((x) => !sensesText.toLowerCase().includes(x))
    .filter((x) => (seen.has(x) ? false : (seen.add(x), true)));
}

function companion(d: Doc, kind: DbCompanion['kind']): DbCompanion {
  const s = d.system;
  const n = notes(d);
  const abilities = {} as DbCompanion['abilities'];
  for (const a of ABILITIES) {
    const v = s.abilities?.[a]?.value;
    if (typeof v === 'number') abilities[a] = v;
    else {
      const noted = notedAbility(n.base, a) || notedAbility(n.raw, a);
      abilities[a] = noted || 10;
      fallback(noted ? 'companion ability from notes' : 'companion ability defaulted to 10');
    }
  }
  let size = SIZES[s.traits?.size] ?? '';
  if (!size) {
    const noted = n.base.match(/\b(Fine|Diminutive|Tiny|Small|Medium|Large|Huge|Gargantuan|Colossal)\b/)?.[1]
      ?? SIZE_MOD[n.base.match(/\(.*?([+-]\d+) size\)/)?.[1] ?? ''];
    size = (noted ?? 'Medium').toLowerCase();
    fallback(noted ? 'companion size from notes' : 'companion size defaulted to medium');
  }
  let naturalArmor = s.attributes?.naturalAC;
  if (typeof naturalArmor !== 'number') {
    const noted = Number(n.raw.match(/\+(\d+) natural\b/)?.[1]);
    naturalArmor = noted || 0;
    fallback(noted ? 'companion natural armor from notes' : 'companion natural armor defaulted to 0');
  }
  const sensesText = senses(d);
  const advancement = n.advancement
    .split('\n')
    .map((l) => l.replace(/\s+:/g, ':').trim())
    .filter((l) => l && !/^[^:]+:(\s*NULL)?$/.test(l))
    .join('\n');
  return {
    name: d.name,
    kind,
    size,
    speed: speed(d, n.raw),
    naturalArmor,
    abilities,
    attacks: attacks(d, n.base, n.raw),
    senses: sensesText,
    special: special(d, n.base, n.raw, sensesText),
    advancement: kind === 'animal' ? text(advancement, 600) : '',
    source: source(s) || n.raw.match(/\bSource:?\s+([^\n]+?)(?=\s+XP\b|\n|$)/)?.[1]?.trim() || '',
  };
}

const companions: DbCompanion[] = opts.content
  ? [
      ...load('pf-companions', opts.content).filter((d) => d.type === 'character').map((d) => companion(d, 'animal')),
      ...load('pf-familiars', opts.content).filter((d) => d.type === 'npc').map((d) => companion(d, 'familiar')),
    ]
  : [];

const evolutions: DbEvolution[] = opts.content
  ? load('pf-eidolon-evolutions', opts.content).flatMap((d) => {
      const m = d.name.match(/^(.*?)\s*\((\d+) EP\)$/);
      if (!m) return [];
      const description = text(d.system.description?.value);
      return [{ name: m[1], cost: Number(m[2]), summary: text(d.system.description?.summary, 200) || text(firstSentence(description), 200), description, source: source(d.system) }];
    })
  : [];

const RACE_SIZES: Record<string, DbRace['size']> = { tiny: 'tiny', sm: 'small', med: 'medium', lg: 'large' };
const ABILITY_KEYS = new Set<string>(ABILITIES);
function raceBonusKey(target: string): string | null {
  if (target === 'allSavingThrows') return 'save';
  if (['fort', 'ref', 'will'].includes(target)) return `save.${target}`;
  if (target === 'ac' || target === 'cmd' || target === 'cmb' || target === 'init') return target;
  const m = target.match(/^skill\.(\w+)(?:\.(\w+))?$/);
  if (m && APP_SKILLS.has(m[1])) return m[2] ? `skill.${m[1]}.${m[2]}` : `skill.${m[1]}`;
  return null;
}
function raceNoteKey(target: string, text: string): string | null {
  if (target === 'attack') return 'attack';
  if (target === 'cl') return /spell resistance/i.test(text) ? 'spell.pen' : 'cl';
  return raceBonusKey(target);
}
function traitFor(traits: DbRaceTrait[], key: string, value: string, hint = ''): string | undefined {
  const words = bonusWords(key);
  const hintWords = new Set(hint.toLowerCase().match(/[a-z]{4,}/g) ?? []);
  const overlap = (t: DbRaceTrait) => (t.text.toLowerCase().match(/[a-z]{4,}/g) ?? []).filter((w) => hintWords.has(w)).length;
  const named = traits.filter((t) => words.test(t.text));
  const pool = named.filter((t) => t.text.includes(value)).length ? named.filter((t) => t.text.includes(value)) : named;
  return pool.toSorted((a, b) => overlap(b) - overlap(a))[0]?.name;
}
function raceTraits(html: string): DbRaceTrait[] {
  const traits: DbRaceTrait[] = [];
  let group = 'Racial Traits';
  for (const m of html.matchAll(/<h\d[^>]*>([\s\S]*?)<\/h\d>|<li>\s*(?:<p>\s*)?<strong>([\s\S]*?)<\/strong>\s*:?\s*([\s\S]*?)<\/li>/g)) {
    if (m[1] !== undefined) {
      const h = text(m[1]).replace(/\s+/g, ' ');
      if (/trait/i.test(h)) group = h.replace(/\s*(racial\s+)?traits?$/i, ' Racial Traits');
      continue;
    }
    if (!/trait/i.test(group)) continue;
    const name = text(m[2]).replace(/\s+/g, ' ').replace(/:$/, '');
    const body = text(m[3], 2000).replace(/^:\s*/, '');
    if (name) traits.push({ name, group, text: body || name });
  }
  return traits;
}
function bonusWords(key: string): RegExp {
  if (key === 'save') return /\b(saving throws?|saves)\b/i;
  if (key === 'cmd') return /\b(cmd|combat maneuver defense)\b/i;
  if (key === 'ac') return /\b(AC|armor class)\b/i;
  if (key === 'attack') return /\battack rolls?\b/i;
  if (key === 'cl' || key === 'spell.pen') return /\b(caster level|spell resistance)\b/i;
  const last = key.split('.').pop()!;
  const words = { fort: 'fortitude', ref: 'reflex', init: 'initiative', cmd: 'cmd', cmb: 'cmb' }[last] ?? last.replace(/([A-Z])/g, ' $1').toLowerCase();
  return new RegExp(`\\b${words}\\b`, 'i');
}
const traitKey = (s: string) =>
  s
    .toLowerCase()
    .replace(/\([^)]*\)/g, '')
    .replace(/\s*racial traits?$/, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
const alternatesByRace = new Map<string, DbAltRaceTrait[]>();
for (const d of opts.content ? load('pf-racial-traits', opts.content) : []) {
  const html = String(d.system.description?.value ?? '');
  const m = html.match(/<strong>\s*Replaced(?:\s*Trait\(s\))?\s*<\/strong>\s*(?:<strong>\s*)?(?:Trait\(s\))?\s*(?:<\/strong>\s*)?:?\s*([\s\S]*?)(?:<br|<\/p>|<hr)/i);
  if (!m) continue;
  const replaces = text(m[1])
    .split(/,\s*|\s+and\s+|;\s*/)
    .map((x) => x.trim().replace(/\.$/, ''))
    .filter(Boolean);
  const body = text(html.includes('<hr') ? html.slice(html.indexOf('<hr')) : html, 2000);
  for (const race of (d.system.tags ?? []) as string[]) {
    const name = d.name.replace(new RegExp(`\\s*\\(${race.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\)$`), '');
    const list = alternatesByRace.get(race) ?? [];
    if (!list.some((x) => x.name === name)) list.push({ name, text: body, replaces, source: source(d.system) });
    alternatesByRace.set(race, list);
  }
}
const spellNameSet = new Map(spells.map((sp) => [sp.name.toLowerCase(), sp.name]));
const knownSpell = (name: string) => spellNameSet.get(name.toLowerCase());
function withSpells<T extends { name: string; text: string; spells?: unknown }>(t: T): T {
  if (!spellNameSet.size) return t;
  const found = parseSpellLikes(t, knownSpell);
  return found.length ? { ...t, spells: found } : t;
}
const races: DbRace[] = load('races').map((d) => {
  const s = d.system;
  const changes = Object.values(s.changes ?? {}) as { target: string; formula: string; type?: string; operator?: string }[];
  const num = (f: string) => (/^[-+]?\d+$/.test(String(f).trim()) ? Number(f) : NaN);
  const abilities: DbRace['abilities'] = {};
  const bonuses: DbRace['bonuses'] = [];
  let naturalArmor = 0;
  let darkvision = 0;
  for (const c of changes) {
    const v = num(c.formula);
    if (Number.isNaN(v)) continue;
    if (ABILITY_KEYS.has(c.target)) abilities[c.target as keyof DbRace['abilities']] = (abilities[c.target as keyof DbRace['abilities']] ?? 0) + v;
    else if (c.target === 'nac') naturalArmor += v;
    else if (c.target === 'sensedv') darkvision = c.operator === 'set' ? v : darkvision + v;
    else {
      const key = raceBonusKey(c.target);
      if (key) bonuses.push({ key, value: v, type: c.type && c.type !== 'base' ? c.type : 'racial' });
      else fallback(`race change not mapped (${c.target})`);
    }
  }
  const html = String(s.description?.value ?? '');
  const traits = raceTraits(html).map(withSpells);
  if (!traits.length) fallback('race without a trait list');
  for (const b of bonuses) {
    const words = bonusWords(b.key);
    const t = traits.find((t) => words.test(t.text) && t.text.includes(String(b.value))) ?? traits.find((t) => words.test(t.text));
    if (t) b.trait = t.name;
    else fallback('race bonus without a trait');
  }
  const notes: NonNullable<DbRace['notes']> = [];
  for (const n of Object.values(s.contextNotes ?? {}) as { target: string; text: string }[]) {
    for (const line of String(n.text ?? '').replace(/\[\[([^\]]*)\]\]/g, '$1').split('\n').map((x) => x.trim()).filter(Boolean)) {
      const key = raceNoteKey(n.target, line);
      if (!key) {
        fallback(`race note not mapped (${n.target})`);
        continue;
      }
      const trait = traitFor(traits, key, line.match(/\d+/)?.[0] ?? '', line);
      if (!trait) fallback('race note without a trait');
      notes.push({ key, text: line, ...(trait ? { trait } : {}) });
    }
  }
  const byKey = new Map(traits.map((t) => [traitKey(t.name), t.name]));
  const abilityTrait = traits.find((t) => /^ability scores?\b/i.test(t.name))?.name;
  const standard = (x: string) => {
    const k = traitKey(x);
    if (byKey.has(k)) return byKey.get(k)!;
    if (abilityTrait && /ability score/i.test(x)) return abilityTrait;
    const near = [...byKey].filter(([y]) => k && y && (` ${y} `.includes(` ${k} `) || ` ${k} `.includes(` ${y} `)));
    return near.length === 1 ? near[0][1] : x;
  };
  const alternates = (alternatesByRace.get(d.name) ?? [])
    .filter((a) => !byKey.has(traitKey(a.name)))
    .map((a) => withSpells({ ...a, replaces: [...new Set(a.replaces.map(standard))] }))
    .sort((a, b) => a.name.localeCompare(b.name));
  for (const a of alternates) for (const x of a.replaces) if (!traits.some((t) => t.name === x)) fallback('alternate racial trait replaces an unknown trait');
  const abilityText = traits.find((t) => /^ability scores? modifiers$/i.test(t.name))?.text ?? '';
  const summary = /^[-+–]/.test(abilityText) ? '' : firstSentence(abilityText);
  const speeds = Object.fromEntries(Object.entries(s.speeds ?? {}).filter(([, v]) => Number(v) > 0).map(([k, v]) => [k, Number(v)]));
  const types = [...(s.creatureTypes ?? [])].join(' ');
  const subtypes = [...(s.creatureSubtypes ?? [])].join(', ');
  return {
    name: d.name,
    core: d.folder === 'RWSoA7Fj9yqo0y9U' || /\bPZO1110\b/.test(source(s)),
    type: subtypes ? `${types} (${subtypes})` : types,
    size: RACE_SIZES[s.size] ?? 'medium',
    speeds,
    abilities,
    flexible: !Object.keys(abilities).length,
    naturalArmor,
    darkvision,
    bonuses,
    notes,
    languages: [...(s.languages ?? [])].map((l: string) => l.replace(/(^|[-\s])\w/g, (x) => x.toUpperCase())),
    traits,
    alternates,
    summary,
    source: source(s),
  };
});

const BUFF_TARGETS: Record<string, string> = {
  attack: 'attack', mattack: 'attack.melee', rattack: 'attack.ranged', wdamage: 'damage', damage: 'damage', mwdamage: 'damage.melee', twdamage: 'damage.ranged', rwdamage: 'damage.ranged',
  allSavingThrows: 'save', fort: 'save.fort', ref: 'save.ref', will: 'save.will', ac: 'ac', nac: 'ac.natural', cmb: 'cmb', cmd: 'cmd', init: 'init',
  skills: 'skills', cl: 'cl', concentration: 'concentration', landSpeed: 'speed', size: 'size.steps',
  ...Object.fromEntries(ABILITIES.map((a) => [a, `ability.${a}`])),
};
function buffKey(target: string): { key: string; type?: string } | null {
  if (target === 'aac') return { key: 'ac', type: 'armor' };
  if (target === 'sac') return { key: 'ac', type: 'shield' };
  if (BUFF_TARGETS[target]) return { key: BUFF_TARGETS[target] };
  const m = target.match(/^skill\.([\w.]+)$/);
  if (!m) return null;
  const skill = (SKILL_CODES[m[1]] ?? m[1]).replace(':', '.');
  return APP_SKILLS.has(skill.split('.')[0]) ? { key: `skill.${skill}` } : null;
}
const EXTRA_LABELS: Record<string, string> = {
  allChecks: 'ability checks', strChecks: 'Str checks', dexChecks: 'Dex checks', wisChecks: 'Wis checks', chaChecks: 'Cha checks',
  strSkills: 'Str-based skills', dexSkills: 'Dex-based skills', chaSkills: 'Cha-based skills', sensedv: 'darkvision (ft)', sensesc: 'scent',
  sensebs: 'blindsight (ft)', sensebse: 'blindsense (ft)', sensetr: 'tremorsense (ft)', spellResist: 'spell resistance', reach: 'reach (ft)',
  critConfirm: 'critical confirmation rolls', tattack: 'thrown attacks', bonusFeats: 'bonus feats', allSpeeds: 'all speeds (ft)',
  strPen: 'Str penalty', dexPen: 'Dex penalty', wisPen: 'Wis penalty',
  attack: 'attack rolls', mattack: 'melee attack rolls', rattack: 'ranged attack rolls', wdamage: 'weapon damage', damage: 'damage', mwdamage: 'melee damage',
  rwdamage: 'ranged damage', twdamage: 'thrown damage', allSavingThrows: 'saving throws', fort: 'Fortitude saves', ref: 'Reflex saves', will: 'Will saves',
  ac: 'AC', nac: 'natural armor', cmb: 'CMB', cmd: 'CMD', init: 'initiative', skills: 'skill checks', cl: 'caster level',
};
const BUFF_TYPES: Record<string, string> = { enh: 'enhancement', resist: 'resistance', base: 'untyped' };
function buffType(type: string, key: string): string {
  if (type === 'haste') return key === 'ac' || key.startsWith('save') ? 'dodge' : 'untyped';
  const t = BUFF_TYPES[type] ?? type ?? 'untyped';
  return BONUS_TYPE_SET.has(t) ? t : 'untyped';
}
function durationText(d: any): string {
  const units = String(d?.units ?? '');
  const value = String(d?.value ?? '').trim();
  if (!units || ['perm', 'inst', 'spec', 'seeText'].includes(units)) return '';
  const unit = { round: 'round', minute: 'minute', hour: 'hour', day: 'day', turn: 'round' }[units] ?? units;
  if (value === '@item.level') return `1 ${unit}/level`;
  if (/^\d+$/.test(value)) return `${value} ${unit}${value === '1' ? '' : 's'}`;
  const m = value.match(/^(\d+)\s*\*\s*@item\.level$/);
  return m ? `${m[1]} ${unit}s/level` : '';
}
const spellSummaries = new Map(spells.map((sp) => [sp.name.toLowerCase(), sp.summary]));
const CATEGORY: Record<string, DbBuff['category']> = { spell: 'spell', feat: 'feat', item: 'item' };
function buff(d: Doc): DbBuff | null {
  const s = d.system;
  const effects: DbBuff['effects'] = [];
  const extra: string[] = [];
  const otherSpeeds: string[] = [];
  let speedUp = '';
  for (const c of Object.values(s.changes ?? {}) as { target: string; formula: string; type?: string }[]) {
    const formula = String(c.formula ?? '').trim();
    if (c.target === 'carryStr' || (c.target === 'carryMult' && !(Number(formula) > 0))) continue;
    if (c.target === 'carryMult') {
      effects.push({ key: 'capacity.mult', value: String(1 + Number(formula)), type: 'untyped' });
      continue;
    }
    const speed = c.target.match(/^(land|burrow|climb|swim|fly)Speed$/);
    const upTo = formula.match(/^min\(@attributes\.speed\.\w+\.base,\s*(\d+)\)$/);
    if (speed && upTo) {
      if (speed[1] === 'land') effects.push({ key: 'speed', value: upTo[1], type: buffType(String(c.type ?? ''), 'speed') });
      else otherSpeeds.push(speed[1]);
      speedUp = upTo[1];
      continue;
    }
    const key = buffKey(c.target);
    const value = translateBuffFormula(formula);
    if (key && value) effects.push({ key: key.key, value, type: key.type ?? buffType(String(c.type ?? 'untyped'), key.key) });
    else {
      fallback(key ? 'buff formula not translated' : `buff change not mapped (${c.target})`);
      const what = EXTRA_LABELS[c.target] ?? c.target.replace(/([A-Z])/g, ' $1').toLowerCase();
      const how = /^[-+]?\d+(\.\d+)?$/.test(formula) ? (Number(formula) >= 0 ? `+${Number(formula)}` : formula) : value ?? '(varies)';
      extra.push(`${what} ${how}${c.type && !['untyped', 'base'].includes(c.type) ? ` (${BUFF_TYPES[c.type] ?? c.type})` : ''}`);
    }
  }
  if (otherSpeeds.length) extra.push(`${otherSpeeds.join(', ')} speed +${speedUp} ft (at most double)`);
  const situational: DbBuff['situational'] = [];
  for (const n of Object.values(s.contextNotes ?? {}) as { target: string; text: string }[]) {
    for (const line of String(n.text ?? '').replace(/\[\[([^\]]*)\]\]/g, '$1').split('\n').map((x) => x.trim()).filter(Boolean)) {
      const key = buffKey(n.target === 'allSavingThrows' ? 'allSavingThrows' : n.target)?.key ?? raceNoteKey(n.target, line);
      if (key) situational.push({ key, text: line });
      else if (!extra.includes(line) && !situational.some((x) => x.text === line)) extra.push(line);
    }
  }
  const leftover = extra.filter((e) => !situational.some((x) => x.text === e));
  extra.splice(0, extra.length, ...leftover);
  if (!effects.length && !situational.length) return null;
  const category = CATEGORY[s.subType] ?? 'custom';
  const summary = ((category === 'spell' && spellSummaries.get(d.name.toLowerCase())) || text(s.description?.value, 200)).replace(/\[\[([^\]]*)\]\]/g, '$1');
  return { name: d.name, category, effects, situational, extra, duration: durationText(s.duration), summary, source: source(s) };
}
const buffs: DbBuff[] = [
  ...load('buffs'),
  ...(opts.content ? load('pf-buffs', opts.content) : []),
  ...(opts.archetypes ? load('pf-arch-buffs', opts.archetypes) : []),
]
  .filter((d) => d.type === 'buff')
  .map(buff)
  .filter((x): x is DbBuff => !!x);

const byName = <T extends { name: string }>(a: T[]) => {
  const seen = new Set<string>();
  return a
    .sort((x, y) => x.name.localeCompare(y.name))
    .filter((x) => (seen.has(x.name) ? false : (seen.add(x.name), true)));
};
const byKindAndName = (a: DbCompanion[]) => byName(a.map((c) => ({ ...c, name: `${c.kind}\u0000${c.name}` }))).map((c) => ({ ...c, name: c.name.split('\u0000')[1] }));

const outputs: Record<string, unknown[]> = { spells: byName(spells), feats: byName(feats), items: byName(items), classes: byName(classOut), races: byName(races), buffs: byName(buffs) };
if (opts.archetypes) outputs.archetypes = archetypes.sort((a, b) => a.classId.localeCompare(b.classId) || a.name.localeCompare(b.name));
if (opts.content) Object.assign(outputs, { companions: byKindAndName(companions), evolutions: byName(evolutions), traits: byName(traits) });
for (const [name, data] of Object.entries(outputs)) {
  if (only && !only.has(name)) continue;
  const json = JSON.stringify(data);
  writeFileSync(join(out, `${name}.json`), json);
  console.log(`${name}: ${data.length} entries, ${(json.length / 1024).toFixed(0)} KiB`);
}
if (unknownSkills.size) console.warn(`unknown class skill codes (dropped): ${[...unknownSkills].sort().join(', ')}`);
for (const [what, n] of Object.entries(fallbacks).sort()) console.log(`fallback: ${what}: ${n}`);

if (only) process.exit(0);

const oglFiles = [
  join(root, '..', 'OGL.txt'),
  ...(opts.content ? [opts['ogl-content'] ?? join(opts.content, '..', 'OGL.txt')] : []),
  ...(opts.archetypes ? [opts['ogl-archetypes'] ?? join(opts.archetypes, '..', 'OGL.txt')] : []),
];
let license = '';
const notices: string[] = [];
for (const file of oglFiles) {
  if (!existsSync(file)) throw new Error(`OGL text not found at ${file}; pass --ogl-content/--ogl-archetypes or place OGL.txt next to the src directory`);
  const lines = readFileSync(file, 'utf8').replace(/\r/g, '').split('\n');
  const i = lines.findIndex((l) => /^15\.\s*COPYRIGHT NOTICE/.test(l));
  if (i < 0) throw new Error(`${file} has no "15. COPYRIGHT NOTICE" section`);
  license ||= lines.slice(0, i + 1).join('\n');
  for (const l of lines.slice(i + 1).map((l) => l.trim())) if (l && !notices.includes(l)) notices.push(l);
}
writeFileSync(join(out, 'OGL.txt'), `${license}\n${notices.join('\n')}\n`);
console.log(`OGL.txt: ${notices.length} copyright notices from ${oglFiles.length} source(s)`);
