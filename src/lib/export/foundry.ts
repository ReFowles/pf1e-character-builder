// Export a character as a Foundry VTT actor for the Pathfinder 1e system, to bring in
// with "Import Data" on an actor there.
//
// The PF1 system's data format differs between its releases (skills, weapon attack
// actions, languages and proficiencies have all moved). This export keeps to what has
// stayed the same: ability scores, details, hit points, coins, classes, feats, traits,
// gear and spells as items, and skill ranks in the long-standing `system.skills` table.
// Everything else travels as text: the full stat block goes into the actor's notes.
import type { ArmorPiece, Character, Item, Weapon } from '../model/types';
import { ABILITIES } from '../model/types';
import type { Derived } from '../rules/derive';
import { gearValue } from '../rules/gear';
import { unitValue, unitWeight } from '../rules/items';
import { materialWeight } from '../rules/materials';
import { statBlock, statBlockText } from '../rules/statBlock';

type Plain = Record<string, unknown>;
export interface FoundryItem {
  name: string;
  type: 'class' | 'feat' | 'weapon' | 'equipment' | 'loot' | 'consumable' | 'spell';
  system: Plain;
}
export interface FoundryActor {
  name: string;
  type: 'character' | 'npc';
  system: Plain;
  items: FoundryItem[];
}

/** Foundry's three-letter skill codes for the sheet's skill keys ("knowledge:arcana" for a Knowledge). */
const SKILL_CODES: Record<string, string> = {
  acrobatics: 'acr', appraise: 'apr', bluff: 'blf', climb: 'clm', craft: 'crf', disableDevice: 'dev', diplomacy: 'dip', disguise: 'dis',
  escapeArtist: 'esc', fly: 'fly', handleAnimal: 'han', heal: 'hea', intimidate: 'int', 'knowledge:arcana': 'kar', 'knowledge:dungeoneering': 'kdu',
  'knowledge:engineering': 'ken', 'knowledge:geography': 'kge', 'knowledge:history': 'khi', 'knowledge:local': 'klo', 'knowledge:nature': 'kna',
  'knowledge:nobility': 'kno', 'knowledge:planes': 'kpl', 'knowledge:religion': 'kre', linguistics: 'lin', perception: 'per', perform: 'prf',
  profession: 'pro', ride: 'rid', senseMotive: 'sen', sleightOfHand: 'slt', spellcraft: 'spl', stealth: 'ste', survival: 'sur', swim: 'swm',
  useMagicDevice: 'umd',
};
const SIZE_CODES: Record<string, string> = { fine: 'fine', diminutive: 'dim', tiny: 'tiny', small: 'sm', medium: 'med', large: 'lg', huge: 'huge', gargantuan: 'grg', colossal: 'col' };
const SCHOOL_CODES: Record<string, string> = { abjuration: 'abj', conjuration: 'con', divination: 'div', enchantment: 'enc', evocation: 'evo', illusion: 'ill', necromancy: 'nec', transmutation: 'trs', universal: 'uni' };
const BAB_CODES = { full: 'high', '3/4': 'med', '1/2': 'low' } as const;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** Plain text as the simple HTML Foundry's text fields hold. */
const html = (text: string) =>
  text
    .split(/\n+/)
    .filter((l) => l.trim())
    .map((l) => `<p>${esc(l)}</p>`)
    .join('');
const price = (gp: number) => ({ base: gp, unit: 'gp' });

/** "NG" → "ng"; true neutral is "tn" in Foundry. Free text that isn't an alignment is left out. */
function alignment(a: string): string | undefined {
  const s = a.trim().toLowerCase().replace(/[^a-z]/g, '');
  if (s === 'n' || s === 'neutral' || s === 'trueneutral') return 'tn';
  if (/^[lnc][gne]$/.test(s)) return s;
  const words = a.trim().toLowerCase().split(/\s+/);
  return words.length === 2 && /^(lawful|neutral|chaotic)$/.test(words[0]) && /^(good|neutral|evil)$/.test(words[1]) ? words[0][0] + words[1][0] : undefined;
}

function skills(c: Character): Plain {
  const out: Record<string, Plain> = {};
  const counts: Record<string, number> = {};
  for (const s of c.skills) {
    if (!s.ranks) continue;
    const sub = (s.subtype ?? '').trim();
    const code = SKILL_CODES[s.skill === 'knowledge' ? `knowledge:${sub.toLowerCase()}` : s.skill];
    if (!code) continue;
    if (['crf', 'prf', 'pro'].includes(code)) {
      // Craft, Perform and Profession hold one sub-skill per specialty: crf1, crf2…
      const n = (counts[code] = (counts[code] ?? 0) + 1);
      const parent = (out[code] ??= { subSkills: {} }) as { subSkills: Record<string, Plain> };
      parent.subSkills[`${code}${n}`] = { name: sub || 'Other', rank: s.ranks };
    } else out[code] = { ...(out[code] ?? {}), rank: s.ranks };
  }
  return out;
}

function classItems(c: Character, d: Derived): FoundryItem[] {
  return c.classes
    .filter((k) => (d.classLevels[k.id] ?? 0) > 0)
    .map((k) => {
      const levels = c.levels.map((l, i) => ({ l, i })).filter(({ l }) => l.classId === k.id);
      // Foundry keeps the hit points rolled for the class; the first character level is the full die when the sheet says so.
      const hp = levels.reduce((n, { l, i }) => n + (i === 0 && c.maxHpFirstLevel ? k.hd : l.hpRoll), 0);
      return {
        name: k.name || 'Class',
        type: 'class' as const,
        system: {
          subType: k.prestige ? 'prestige' : 'base',
          tag: (k.name || 'class').toLowerCase().replace(/[^a-z0-9]+/g, ''),
          level: d.classLevels[k.id],
          hd: k.hd,
          hp,
          bab: BAB_CODES[k.bab],
          savingThrows: Object.fromEntries((['fort', 'ref', 'will'] as const).map((s) => [s, { value: k.goodSaves.includes(s) ? 'high' : 'low' }])),
          skillsPerLevel: k.skillRanks,
        },
      };
    });
}

const featItem = (name: string, subType: 'feat' | 'trait' | 'classFeat', description: string): FoundryItem => ({ name, type: 'feat', system: { subType, description: { value: html(description) } } });

function weaponItem(w: Weapon): FoundryItem {
  return {
    name: w.name || 'Weapon',
    type: 'weapon',
    system: {
      quantity: w.quantity,
      weight: { value: materialWeight(w) },
      price: price(gearValue(w, 'weapon')),
      masterwork: w.masterwork || w.enhancement > 0,
      enh: w.enhancement || null,
      equipped: !w.notCarried,
      carried: !w.notCarried,
      // The attack itself isn't exported (its format differs by system version); the numbers are here to set it up from.
      description: { value: html([`Damage ${w.damage || '—'}, critical ${w.critRange < 20 ? `${w.critRange}–20/` : ''}${w.crit || '×2'}${w.range ? `, range ${w.range}` : ''}${w.type ? `, type ${w.type}` : ''}.`, ...w.specials.map((s) => `Special ability: ${s.name}.`), w.notes].filter(Boolean).join('\n')) },
    },
  };
}

function armorItem(a: ArmorPiece): FoundryItem {
  return {
    name: a.name || (a.kind === 'shield' ? 'Shield' : 'Armor'),
    type: 'equipment',
    system: {
      subType: a.kind,
      slot: a.kind,
      quantity: a.quantity,
      weight: { value: materialWeight(a) },
      price: price(gearValue(a, 'armor')),
      masterwork: a.masterwork || a.enhancement > 0,
      equipped: a.equipped && !a.notCarried,
      carried: !a.notCarried,
      armor: { value: a.acBonus, dex: a.maxDex, acp: Math.abs(a.checkPenalty), enh: a.enhancement },
      spellFailure: a.spellFailure,
      description: { value: html([...a.specials.map((s) => `Special ability: ${s.name}.`), a.notes].filter(Boolean).join('\n')) },
    },
  };
}

function gearItem(it: Item): FoundryItem {
  const consumable = it.consumable ? (/^potion\b/i.test(it.name) ? 'potion' : /^scroll\b/i.test(it.name) ? 'scroll' : /^wand\b/i.test(it.name) ? 'wand' : 'misc') : null;
  const common = {
    quantity: it.quantity,
    weight: { value: unitWeight(it) },
    price: price(unitValue(it)),
    carried: !it.notCarried,
    equipped: it.equipped,
    description: { value: html(it.notes) },
    ...(it.magic && (it.aura.school || it.aura.cl) ? { aura: { school: SCHOOL_CODES[it.aura.school.toLowerCase()] ?? it.aura.school }, cl: it.aura.cl } : {}),
  };
  if (consumable) return { name: it.name || 'Item', type: 'consumable', system: { ...common, subType: consumable, uses: it.consumable === 'charges' ? { per: 'charges', value: it.charges, maxFormula: '50' } : { per: 'single' } } };
  // Worn magic items are equipment in their slot; everything else is loot.
  if (it.magic && it.slot) return { name: it.name || 'Item', type: 'equipment', system: { ...common, subType: 'wondrous', slot: it.slot } };
  return { name: it.name || 'Item', type: 'loot', system: { ...common, subType: it.ammo ? 'ammo' : it.tradeGood ? 'tradeGoods' : 'gear' } };
}

function spellItems(c: Character): FoundryItem[] {
  return c.spellcasting.flatMap((b, i) =>
    b.spells
      .filter((s) => s.name.trim())
      .map((s) => ({
        name: s.name,
        type: 'spell' as const,
        system: {
          level: s.level,
          school: SCHOOL_CODES[s.school.toLowerCase()] ?? s.school,
          // The first casting block is Foundry's primary spellbook, the next secondary, and so on.
          spellbook: ['primary', 'secondary', 'tertiary', 'spelllike'][i] ?? 'primary',
          preparation: { value: Math.max(0, s.prepared - s.used), max: s.prepared },
          description: { value: html(s.notes) },
        },
      })),
  );
}

/** The character as a Foundry PF1 actor. `d` is `derive(c)`. */
export function toFoundryActor(c: Character, d: Derived): FoundryActor {
  const align = alignment(c.info.alignment);
  const items: FoundryItem[] = [
    ...classItems(c, d),
    ...c.feats.filter((f) => f.name.trim()).map((f) => featItem(f.name, 'feat', f.description)),
    ...c.traits.filter((t) => t.name.trim()).map((t) => featItem(t.name, 'trait', t.description)),
    ...c.classAbilities.filter((a) => a.name.trim()).map((a) => featItem(a.name, 'classFeat', a.description)),
    ...c.weapons.filter((w) => !w.unarmed).map(weaponItem),
    ...c.armor.map(armorItem),
    ...c.items.map(gearItem),
    ...spellItems(c),
  ];
  const bio = [c.bio.backstory, ...(['likes', 'dislikes', 'fears', 'goals'] as const).map((k) => (c.bio[k].trim() ? `${k[0].toUpperCase()}${k.slice(1)}: ${c.bio[k].trim()}` : ''))].filter((x) => x.trim()).join('\n');
  return {
    name: c.info.name.trim() || 'Character',
    type: c.npcMode ? 'npc' : 'character',
    system: {
      abilities: Object.fromEntries(ABILITIES.map((a) => [a, { value: d.abilities[a].score }])),
      attributes: {
        // Damage is an offset from full hit points.
        hp: { offset: -c.hp.damage, temp: c.hp.temp, nonlethal: c.hp.nonlethal },
        naturalAC: c.naturalArmor,
        sr: { formula: c.spellResistance ? String(c.spellResistance) : '' },
        speed: { land: { base: c.speeds.base }, ...Object.fromEntries(c.speeds.other.filter((s) => s.value && /^(fly|swim|climb|burrow)$/.test(s.mode)).map((s) => [s.mode, { base: s.value }])) },
      },
      details: {
        ...(align ? { alignment: align } : {}),
        xp: { value: c.xp.current },
        deity: c.info.deity,
        age: c.bio.age,
        gender: c.bio.gender,
        height: c.bio.height,
        weight: c.bio.weight,
        biography: { value: html(bio) },
        // The whole sheet as a stat block, so anything that didn't map is still to hand.
        notes: { value: html(statBlockText(statBlock(c, d))) },
      },
      traits: { size: SIZE_CODES[d.effectiveSize] ?? 'med' },
      currency: { ...c.currency.carried },
      skills: skills(c),
    },
    items,
  };
}

export const foundryFileName = (c: Character) => `${(c.info.name || 'character').trim().replace(/[^\w\- ]+/g, '').replace(/\s+/g, '-') || 'character'}.foundry-pf1.json`;
