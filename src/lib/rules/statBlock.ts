// A Bestiary-style stat block for an NPC, built from the sheet and its derived numbers.
import type { Character } from '../model/types';
import { ABILITIES } from '../model/types';
import type { Total } from './bonuses';
import type { Derived } from './derive';
import { itemsOnCharacter } from './items';

export const NPC_CLASS_NAMES = new Set(['adept', 'aristocrat', 'commoner', 'expert', 'warrior']);

/** Challenge ratings below 1, one step down at a time. */
const FRACTIONS = ['1/2', '1/3', '1/4', '1/6', '1/8'];
const XP_BY_CR: Record<string, number> = {
  '1/8': 50, '1/6': 65, '1/4': 100, '1/3': 135, '1/2': 200,
  1: 400, 2: 600, 3: 800, 4: 1200, 5: 1600, 6: 2400, 7: 3200, 8: 4800, 9: 6400, 10: 9600,
  11: 12800, 12: 19200, 13: 25600, 14: 38400, 15: 51200, 16: 76800, 17: 102400, 18: 153600, 19: 204800, 20: 307200,
  21: 409600, 22: 614400, 23: 819200, 24: 1228800, 25: 1638400,
};

/**
 * Challenge rating from class levels (Core Rulebook, "Creating NPCs"): levels − 1, or levels − 2
 * when every level is in an NPC class. Below 1 it steps down through 1/2, 1/3, 1/4, 1/6, 1/8.
 */
export function crFromLevels(classes: { name: string; levels: number }[]): string {
  const taken = classes.filter((k) => k.levels > 0);
  const total = taken.reduce((n, k) => n + k.levels, 0);
  if (!total) return '';
  const cr = total - (taken.every((k) => NPC_CLASS_NAMES.has(k.name.trim().toLowerCase())) ? 2 : 1);
  return cr >= 1 ? String(cr) : (FRACTIONS[Math.min(FRACTIONS.length - 1, -cr)] ?? '1/8');
}

/** XP award for a challenge rating; null when the rating isn't on the table. */
export const xpForCr = (cr: string): number | null => XP_BY_CR[cr.trim()] ?? null;

export interface StatLine {
  /** Bold lead-in ("AC", "Melee"); absent for plain lines. */
  label?: string;
  text: string;
}
export interface StatBlock {
  name: string;
  cr: string;
  xp: number | null;
  /** Race and classes, then alignment, size and type, then initiative and senses. */
  intro: StatLine[];
  sections: { title: string; lines: StatLine[] }[];
  /** Special abilities written out in full. */
  abilities: { name: string; text: string }[];
}

const fmt = (n: number) => (n >= 0 ? `+${n}` : `${n}`);
const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const ORD = ['0', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th'];
const line = (label: string | undefined, text: string): StatLine[] => (text.trim() ? [{ label, text: text.trim() }] : []);

/** "+6 armor, +2 Dex, +2 shield": what makes up an AC, grouped by bonus type. */
function acParts(ac: Total): string {
  const by = new Map<string, number>();
  for (const p of ac.parts) {
    if (!p.applied || p.source === 'Base') continue;
    const k = p.type === 'untyped' ? p.source : p.type;
    by.set(k, (by.get(k) ?? 0) + p.value);
  }
  return [...by].filter(([, v]) => v).map(([k, v]) => `${fmt(v)} ${k === 'Dex' ? 'Dex' : k.toLowerCase()}`).join(', ');
}

export function statBlock(c: Character, d: Derived): StatBlock {
  const classes = c.classes.map((k) => ({ name: k.name, levels: d.classLevels[k.id] ?? 0, hd: k.hd })).filter((k) => k.levels > 0);
  const cr = c.npc.cr.trim() || crFromLevels(classes);
  const skill = (key: string) => c.skills.find((s) => s.skill === key);
  const perception = skill('perception');

  // --- Intro
  const senses = c.senses.filter((s) => s.name.trim()).map((s) => `${s.name.toLowerCase()}${s.range ? ` ${s.range} ft.` : ''}`);
  const intro: StatLine[] = [
    ...line(undefined, [c.info.race, classes.map((k) => `${k.name.toLowerCase()} ${k.levels}`).join('/')].filter(Boolean).join(' ')),
    ...line(undefined, [c.info.alignment, cap(d.effectiveSize), c.npc.type].filter(Boolean).join(' ')),
    { label: 'Init', text: [fmt(d.init.total), senses.length ? `Senses ${senses.join(', ')}` : '', perception ? `Perception ${fmt(d.skills[perception.id]?.total ?? 0)}` : ''].filter(Boolean).join('; ') },
  ];

  // --- Defense
  const hd = classes.map((k) => `${k.levels}d${k.hd}`).join('+');
  const defense: StatLine[] = [
    { label: 'AC', text: `${d.ac.normal.total}, touch ${d.ac.touch.total}, flat-footed ${d.ac.flatFooted.total}${acParts(d.ac.normal) ? ` (${acParts(d.ac.normal)})` : ''}` },
    { label: 'hp', text: `${d.hp.max.total}${hd ? ` (${d.level} HD; ${hd})` : ''}` },
    { label: 'Fort', text: `${fmt(d.saves.fort.total)}, Ref ${fmt(d.saves.ref.total)}, Will ${fmt(d.saves.will.total)}` },
    ...line('DR', c.damageReduction),
    ...line('Resist / Immune', c.resistances.map((r) => r.name.trim()).filter(Boolean).join(', ')),
    ...line('SR', c.spellResistance ? String(c.spellResistance) : ''),
  ];

  // --- Offense
  const speeds = [`${d.speed.base} ft.`, ...c.speeds.other.filter((s) => s.value).map((s) => `${s.mode} ${s.value} ft.${s.maneuverability ? ` (${s.maneuverability})` : ''}`)];
  const attackLine = (kind: 'melee' | 'ranged') =>
    c.weapons
      .filter((w) => w.kind === kind && !w.hidden && !w.notCarried)
      .map((w) => {
        const wd = d.weapons[w.id];
        if (!wd) return '';
        const name = `${w.enhancement > 0 ? `+${w.enhancement} ` : w.masterwork ? 'mwk ' : ''}${[...w.specials.map((s) => s.name.toLowerCase()), (w.name || 'weapon').toLowerCase()].join(' ')}`;
        const crit = [wd.critRange < 20 ? `${wd.critRange}–20` : '', wd.crit && wd.crit !== '×2' ? wd.crit : ''].filter(Boolean).join('/');
        const extra = wd.extraDamage.map((x) => ` plus ${x.notation}${x.type ? ` ${x.type}` : ''}`).join('');
        return `${name} ${wd.attacks.map(fmt).join('/')} (${wd.damageDice || '—'}${wd.damageBonus ? fmt(wd.damageBonus) : ''}${crit ? `/${crit}` : ''}${extra})`;
      })
      .filter(Boolean)
      .join(' or ');
  const spellLines = c.spellcasting.flatMap((b) => {
    const sd = d.spellcasting[b.id];
    if (!sd || !b.spells.length) return [];
    const k = c.classes.find((x) => x.id === b.classId);
    const levels = [...new Set(b.spells.map((s) => s.level))].sort((x, y) => y - x);
    return [
      { label: `${k?.name ?? (b.label.trim() || 'Other')} Spells ${b.kind === 'prepared' ? 'Prepared' : 'Known'}`, text: `(CL ${ORD[sd.casterLevel] ?? `${sd.casterLevel}th`}; concentration ${fmt(sd.concentration)})` },
      ...levels.map((lvl) => {
        const perDay = lvl === 0 ? 'at will' : b.kind === 'spontaneous' && sd.slots[lvl] != null ? `${sd.slots[lvl]}/day` : '';
        const names = b.spells
          .filter((s) => s.level === lvl && s.name.trim())
          .map((s) => `${s.name.toLowerCase()}${b.kind === 'prepared' && s.prepared > 1 ? ` (${s.prepared})` : ''}${s.save && !/^(none|no)?$/i.test(s.save.trim()) ? ` (DC ${sd.dcs[lvl]})` : ''}`)
          .sort();
        return { text: `${ORD[lvl] ?? lvl}${perDay ? ` (${perDay})` : ''}—${names.join(', ')}` };
      }),
    ];
  });
  const offense: StatLine[] = [{ label: 'Speed', text: speeds.join(', ') }, ...line('Melee', attackLine('melee')), ...line('Ranged', attackLine('ranged')), ...spellLines];

  // --- Statistics
  const skills = c.skills
    .filter((s) => s.ranks > 0 && d.skills[s.id])
    .map((s) => `${d.skills[s.id].label} ${fmt(d.skills[s.id].total)}`)
    .sort();
  const onHand = itemsOnCharacter(c.items);
  const gearName = (g: { name: string; enhancement: number; masterwork: boolean; quantity: number }) => `${g.quantity > 1 ? `${g.quantity} ` : ''}${g.enhancement > 0 ? `+${g.enhancement} ` : g.masterwork ? 'mwk ' : ''}${g.name.toLowerCase()}`;
  const gear = [
    ...c.armor.filter((a) => !a.notCarried && a.name.trim()).map(gearName),
    ...c.weapons.filter((w) => !w.notCarried && !w.unarmed && w.name.trim()).map(gearName),
    ...onHand.filter((it) => it.name.trim() && it.quantity > 0).map((it) => `${it.quantity > 1 ? `${it.quantity} ` : ''}${it.name.toLowerCase()}`),
  ];
  const coins = Object.entries(c.currency.carried).filter(([, n]) => n > 0).map(([k, n]) => `${n} ${k}`);
  const statistics: StatLine[] = [
    { label: 'Str', text: ABILITIES.map((a, i) => `${i ? `${cap(a)} ` : ''}${d.abilities[a].score}`).join(', ') },
    { label: 'Base Atk', text: `${fmt(d.bab)}; CMB ${fmt(d.cmb.total)}; CMD ${d.cmd.total}` },
    ...line('Feats', c.feats.map((f) => f.name.trim()).filter(Boolean).sort().join(', ')),
    ...line('Traits', c.traits.filter((t) => t.kind !== 'racial').map((t) => t.name.trim()).filter(Boolean).sort().join(', ')),
    ...line('Skills', skills.join(', ')),
    ...line('Languages', c.info.languages.join(', ')),
    ...line('SQ', c.classAbilities.map((a) => a.name.trim().toLowerCase()).filter(Boolean).join(', ')),
    ...line('Gear', [...gear, ...coins].join(', ')),
  ];

  return {
    name: c.info.name.trim() || 'Unnamed NPC',
    cr,
    xp: xpForCr(cr),
    intro,
    sections: [
      { title: 'Defense', lines: defense },
      { title: 'Offense', lines: offense },
      { title: 'Statistics', lines: statistics },
    ],
    abilities: c.specialAbilities.filter((a) => a.name.trim() && a.notes.trim() && a.origin?.kind !== 'item').map((a) => ({ name: a.name.trim(), text: a.notes.trim() })),
  };
}

/** The stat block as plain text, for pasting into notes or a chat. */
export function statBlockText(sb: StatBlock): string {
  const l = (x: StatLine) => (x.label ? `${x.label} ${x.text}` : x.text);
  return [
    `${sb.name}${sb.cr ? ` — CR ${sb.cr}` : ''}`,
    ...(sb.xp !== null ? [`XP ${sb.xp.toLocaleString('en-US')}`] : []),
    ...sb.intro.map(l),
    ...sb.sections.flatMap((s) => [s.title.toUpperCase(), ...s.lines.map(l)]),
    ...(sb.abilities.length ? ['SPECIAL ABILITIES', ...sb.abilities.map((a) => `${a.name}: ${a.text}`)] : []),
  ].join('\n');
}
