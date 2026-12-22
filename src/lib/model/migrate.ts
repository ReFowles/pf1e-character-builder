import { uid } from './id';
import { splitCrit } from './crit';
import { isClassSkill } from '../rules/skills';
import { RETIRED_MACRO_FEATS, bonusRowsFor, featKey } from '../rules/featBonuses';
import { round2 } from '../rules/math';
import { compositeCost, enchantCost, ratingFromName } from '../rules/gear';
import { presetEffects } from '../rules/itemEffects';
import { coinsToGp } from '../rules/tables';
import { consumableKindOf } from '../rules/consumables';

type Plain = Record<string, any>;

const arr = (v: unknown): Plain[] => (Array.isArray(v) ? v : []);

export function parseGp(raw: unknown): number {
  if (typeof raw === 'number') return raw;
  if (typeof raw !== 'string') return 0;
  const m = raw.replace(/,/g, '').match(/(\d+(?:\.\d+)?)\s*(pp|gp|sp|cp)?/i);
  if (!m) return 0;
  const unit = (m[2] ?? 'gp').toLowerCase() as 'pp' | 'gp' | 'sp' | 'cp';
  return round2(coinsToGp({ pp: 0, gp: 0, sp: 0, cp: 0, [unit]: Number(m[1]) }));
}

export function parseFcbNote(note: string): { amount: string; label: string } {
  const m = note.trim().match(/^\+?\s*(\d+(?:\s*\/\s*\d+)?)\s+(.*)$/);
  if (!m) return { amount: '1', label: note.trim() };
  return { amount: m[1].replace(/\s+/g, ''), label: m[2].trim() };
}

const STEPS: Record<number, (d: Plain) => Plain> = {
  1: (d) => {
    const sp = d.speeds ?? {};
    const other = ['fly', 'swim', 'climb', 'burrow']
      .filter((mode) => Number(sp[mode]) > 0)
      .map((mode) => ({
        id: uid(),
        mode,
        value: Number(sp[mode]),
        maneuverability: mode === 'fly' ? (sp.flyManeuverability ?? '') : '',
      }));
    const speeds = { base: sp.base ?? 30, armored: sp.armored ?? 0, other };

    const levels = arr(d.levels).map((l) => {
      const fcb = l.fcb ?? {};
      if (fcb.kind !== 'other' || typeof fcb.note !== 'string' || !fcb.note.trim()) {
        return { ...l, fcb: { kind: fcb.kind ?? 'hp', label: '', amount: '' } };
      }
      return { ...l, fcb: { kind: 'other', ...parseFcbNote(fcb.note) } };
    });

    const items = arr(d.items).map(({ value, ...it }) => ({ ...it, price: parseGp(value) }));

    const classSkills = arr(d.classes).flatMap((k) => arr(k.classSkills) as unknown as string[]);
    let skills = arr(d.skills).filter(
      (s) =>
        s.skill !== 'knowledge' ||
        Number(s.ranks) > 0 ||
        (Number(s.misc) || 0) !== 0 ||
        s.favorite ||
        s.classSkill === true ||
        isClassSkill(classSkills, 'knowledge', s.subtype),
    );
    if (Array.isArray(d.skills) && !skills.some((s) => s.skill === 'knowledge')) {
      const at = arr(d.skills).findIndex((s) => s.skill === 'knowledge');
      skills = [...skills];
      skills.splice(Math.max(0, at), 0, { id: uid(), skill: 'knowledge', subtype: '', ranks: 0, favorite: false, misc: 0 });
    }

    return { ...d, speeds, levels, items, ...(Array.isArray(d.skills) ? { skills } : {}) };
  },
};

STEPS[2] = (d) => {
  const fromMagic = arr(d.magicItems).map((m) => ({
    id: m.id ?? uid(),
    name: m.name ?? '',
    quantity: 1,
    weight: Number(m.weight) || 0,
    price: Number(m.price) || 0,
    equipped: true,
    slot: m.slot ?? 'slotless',
    notes: m.notes ?? '',
  }));
  const { magicItems: _m, ...rest } = d;
  return {
    ...rest,
    items: [...arr(d.items), ...fromMagic],
    favoriteOrder: arr(d.skills).filter((s) => s.favorite).map((s) => s.id),
    spellcasting: arr(d.spellcasting).map((b) => ({ ...b, domainSlot: b.domainSlot ?? b.table === 'cleric' })),
  };
};

STEPS[3] = (d) => {
  const { tierMisc, ...mythic } = (d.mythic ?? {}) as Plain;
  const sections = { ...((d.ui as Plain | undefined)?.sections as Plain | undefined) };
  const old = sections.spellcasting;
  delete sections.spellcasting;
  if (old) for (const b of arr(d.spellcasting)) sections[`spells-${b.id}`] ??= { ...old };
  return {
    ...d,
    mythic: { ...mythic, paragon: (Number(tierMisc) || 0) >= 2, surgeUpgrades: 0 },
    ui: { ...((d.ui as Plain | undefined) ?? {}), sections },
  };
};

STEPS[4] = (d) => ({
  ...d,
  spellcasting: arr(d.spellcasting).map((b) =>
    b.classId ? b : { ...b, casterLevel: Number(b.casterLevelMisc) || 0, casterLevelMisc: 0 },
  ),
});

STEPS[5] = (d) => {
  const ui = (d.ui ?? {}) as Plain;
  const sections = { ...((ui.sections as Plain | undefined) ?? {}) };
  if (sections['tab:combat']) {
    sections['tab:core'] ??= sections['tab:combat'];
    delete sections['tab:combat'];
  }
  return { ...d, ui: { ...ui, sections } };
};

STEPS[6] = (d) => {
  const { favoredClassId, ...rest } = d;
  const feats = arr(d.feats);
  const bonuses = arr(d.bonuses);
  const macros = arr(d.macros).filter((m) => {
    const feat = RETIRED_MACRO_FEATS[m.libraryId] ?? (featKey(String(m.name ?? '')) === String(m.name ?? '').trim() ? String(m.name).trim() : undefined);
    if (!feat || m.active === false) return true;
    if (!feats.some((f) => featKey(String(f.name ?? '')) === feat)) feats.push({ id: uid(), name: feat, level: 1, source: 'Level', type: '', description: '' });
    if (!bonuses.some((b) => b.source === feat)) bonuses.push(...bonusRowsFor(feat, uid));
    return false;
  });
  return {
    ...rest,
    favoredClassIds: favoredClassId ? [favoredClassId] : [],
    feats,
    bonuses,
    macros,
    resistances: arr(d.resistances).map(({ value, ...r }) => ({ ...r, name: [r.name, value].map((x) => String(x ?? '').trim()).filter(Boolean).join(' ') })),
  };
};

STEPS[7] = (d) => ({
  ...d,
  weapons: arr(d.weapons).map((w) => ({ ...w, ...splitCrit(String(w.crit ?? '')) })),
});

STEPS[8] = (d) => ({
  ...d,
  spellsTab: arr(d.spellcasting).length > 0,
});

STEPS[9] = (d) => ({
  ...d,
  weapons: arr(d.weapons).map((w) => ({
    ...w,
    ammo: typeof w.ammo === 'string' ? (w.ammo.trim() ? [{ id: uid(), name: w.ammo.trim(), count: 0 }] : []) : arr(w.ammo),
  })),
  resources: arr(d.resources).map(({ current, ...r }) => {
    const left = Number(current) || 0;
    return String(r.maxExpr ?? '').trim()
      ? { ...r, used: 0, legacyCurrent: left }
      : { ...r, used: Math.max(0, (Number(r.max) || 0) - left) };
  }),
});

STEPS[10] = (d) => {
  const plain = (kind: 'weapon' | 'armor') => (g: Plain): Plain => {
    const enhancement = Number(g.enhancement) || 0;
    const price = Number(g.price) || 0;
    const cost = enchantCost({ masterwork: false, enhancement }, kind);
    return enhancement > 0 && price >= cost ? { ...g, price: round2(price - cost) } : g;
  };
  return { ...d, weapons: arr(d.weapons).map(plain('weapon')), armor: arr(d.armor).map(plain('armor')) };
};

STEPS[11] = (d) => ({
  ...d,
  items: arr(d.items).map((it) => (Array.isArray(it.effects) ? it : { ...it, effects: presetEffects(String(it.name ?? '')).map((e) => ({ id: uid(), ...e })) })),
});

STEPS[12] = (d) => ({
  ...d,
  items: arr(d.items).map((it) => ({ ...it, magic: !!it.slot || arr(it.effects).length > 0 })),
});

STEPS[13] = (d) => ({
  ...d,
  senses: (Array.isArray(d.senses) ? d.senses : []).map((s: unknown) => {
    if (typeof s !== 'string') return s;
    const m = /^(.*?)[\s,:]*(\d+)\s*(?:ft\.?|feet)?$/i.exec(s.trim());
    return { id: uid(), name: (m ? m[1] : s).trim(), range: m ? Number(m[2]) : 0 };
  }),
});

STEPS[14] = (d) => ({
  ...d,
  heroPointsRule: true,
});

STEPS[15] = (d) => {
  const old = { enhancement: 'enhancement', inherent: 'inherent', misc: 'untyped' } as const;
  const columns: string[] = [];
  const abilities: Plain = {};
  for (const [a, raw] of Object.entries((d.abilities ?? {}) as Plain)) {
    const { enhancement, inherent, misc, ...rest } = raw ?? {};
    const extra: Plain = { ...(rest.extra ?? {}) };
    for (const [k, type] of Object.entries(old)) {
      const v = Number({ enhancement, inherent, misc }[k]) || 0;
      if (v !== 0) {
        extra[type] = v;
        if (!columns.includes(type)) columns.push(type);
      }
    }
    abilities[a] = { ...rest, extra };
  }
  return { ...d, abilities, abilityColumns: columns };
};

STEPS[16] = (d) => ({
  ...d,
  items: arr(d.items).map((it) => ('consumable' in it ? it : { ...it, consumable: consumableKindOf({ name: String(it.name ?? ''), charges: Number(it.charges) || 0 }) })),
});

STEPS[17] = (d) => ({
  ...d,
  weapons: arr(d.weapons).map((w) => (/^\s*unarmed( strike)?\s*$/i.test(String(w.name ?? '')) ? { ...w, unarmed: true, flurry: true } : w)),
});

STEPS[18] = (d) => ({
  ...d,
  macros: arr(d.macros).map((m) => {
    const id = String(m.libraryId ?? '') || String(m.name ?? '').trim().toLowerCase().replace(/\s+/g, '-');
    const key = id === 'haste' ? 'attack.extra' : id === 'rapid-shot' ? 'attack.extra.ranged' : '';
    return key && !arr(m.effects).some((e) => e.key === key) ? { ...m, effects: [...arr(m.effects), { id: uid(), key, value: '1', type: 'untyped' }] } : m;
  }),
});

STEPS[19] = (d) => {
  const items = [...arr(d.items)];
  const weapons = arr(d.weapons).map((w) => {
    const { ammo, ...rest } = w;
    const ammoIds = arr(ammo).map((a) => {
      const id = typeof a.id === 'string' && a.id ? a.id : uid();
      items.push({
        id,
        name: String(a.name ?? ''),
        quantity: Number(a.count) || 0,
        price: Number(a.price) || 0,
        weight: Number(a.weight) || 0,
        notCarried: !!w.notCarried,
        ammo: { masterwork: !!a.masterwork, enhancement: Number(a.enhancement) || 0, material: typeof a.material === 'string' ? a.material : '', specials: [] },
      });
      return id;
    });
    return { ...rest, ammoIds };
  });
  return { ...d, items, weapons };
};

STEPS[20] = (d) => ({
  ...d,
  weapons: arr(d.weapons).map((w) => {
    const name = String(w.name ?? '');
    const strRating = ratingFromName(name);
    if (strRating === null) return { ...w, strRating: null };
    const cost = compositeCost({ strRating, name });
    const price = Number(w.price) || 0;
    return { ...w, strRating, price: price - cost >= (/short/i.test(name) ? 75 : 100) ? price - cost : price };
  }),
});

export function migrate(data: Plain): Plain {
  let version = typeof data.schemaVersion === 'number' ? data.schemaVersion : 1;
  let out = data;
  while (STEPS[version]) {
    out = STEPS[version](out);
    version += 1;
  }
  return { ...out, schemaVersion: version };
}
