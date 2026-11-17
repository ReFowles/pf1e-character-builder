// Copying a race from the rules data onto a character: ability modifiers, size,
// speeds, natural armor, flat racial bonuses and languages. Traits are added one
// at a time (or all at once) from the race dialog. Characters keep copies only;
// they never reference the database.
import type { DbAltRaceTrait, DbRace, DbRaceTrait } from '../db/types';
import { usesPerDay, type SpellLike } from './spellLikes';
import { make } from '../model/defaults';
import { ABILITIES, type Ability, type BonusType, type Character, type SpecialAbility, type Trait, type UseCounter } from '../model/types';

/** Races that put +2 on one ability score of the player's choice (races.json `flexible`). */
export const PICK_ONE_RACES = ['Human', 'Half-Elf', 'Half-Orc', 'Primitive Human'];

/** True for a race that picks its own +2 (by name, case-insensitive). */
export const isPickOneRace = (name: string) => PICK_ONE_RACES.some((r) => r.toLowerCase() === name.trim().toLowerCase());

/** Ability modifiers a race gives; a pick-one race gives +2 to `choice` (none until chosen). */
export function raceAbilities(r: DbRace, choice: Ability | null): Record<Ability, number> {
  return Object.fromEntries(ABILITIES.map((a) => [a, r.flexible ? (a === choice ? 2 : 0) : (r.abilities[a] ?? 0)])) as Record<Ability, number>;
}

/** Racial traits that are special senses (the data only gives darkvision a range). */
const SENSE_TRAITS = /^(low-light vision|scent|blindsense|blindsight|tremorsense|lifesense)\b/i;

/** Senses a race gives: darkvision with its range, and rangeless ones such as low-light vision or scent. Senses from `replaced` traits are left out. */
export function raceSenses(r: DbRace, replaced: ReadonlySet<string> = new Set()): { name: string; range: number }[] {
  const darkvisionGone = [...replaced].some((n) => /darkvision/i.test(n));
  return [
    ...(r.darkvision && !darkvisionGone ? [{ name: 'Darkvision', range: r.darkvision }] : []),
    ...r.traits.filter((t) => SENSE_TRAITS.test(t.name) && !replaced.has(t.name)).map((t) => ({ name: t.name.replace(/\s*\(.*\)$/, ''), range: 0 })),
  ];
}

/** Flat bonuses a race gives, less those of `replaced` traits. */
export const raceBonuses = (r: DbRace, replaced: ReadonlySet<string> = new Set()) => r.bonuses.filter((b) => !b.trait || !replaced.has(b.trait));

/** Situational notes a race gives ("+4 dodge vs giants"), less those of `replaced` traits. */
export const raceNotes = (r: DbRace, replaced: ReadonlySet<string> = new Set()) => (r.notes ?? []).filter((n) => !n.trait || !replaced.has(n.trait));

// --- Alternate racial traits ---------------------------------------------------

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The race's alternate traits the sheet has (in Traits as racial, or in Special Abilities). */
export const takenAlternates = (c: Character, r: DbRace): DbAltRaceTrait[] =>
  (r.alternates ?? []).filter((a) => c.traits.some((t) => t.kind === 'racial' && sameName(t.name, a.name)) || c.specialAbilities.some((x) => sameName(x.name, a.name)));

/** Standard trait names given up for the `taken` alternates. */
export const replacedTraits = (taken: DbAltRaceTrait[]): Set<string> => new Set(taken.flatMap((a) => a.replaces));

/** Put an alternate on the sheet (in Traits, with its spells in Special Abilities) and take off the standard traits it replaces. Returns the names removed. */
export function takeAlternate(c: Character, r: DbRace, a: DbAltRaceTrait): string[] {
  addRacialTrait(c, r.name, { name: a.name, group: 'Alternate Racial Traits', text: a.text, spells: a.spells });
  const removed: string[] = [];
  for (const name of a.replaces) {
    // Listed standard traits come off with the spells they added; names the data doesn't list (or typed by hand) go by name.
    const t = r.traits.find((x) => sameName(x.name, name)) ?? { name, text: '' };
    if (onSheet(c, t) || c.specialAbilities.some((x) => sameName(x.name, t.name))) removed.push(t.name);
    removeRacialTrait(c, r.name, t);
  }
  return removed;
}

/** Take an alternate back off the sheet. */
export function dropAlternate(c: Character, race: string, a: DbAltRaceTrait): void {
  removeRacialTrait(c, race, a);
}

const sameSense = (a: { name: string }, b: { name: string }) => a.name.trim().toLowerCase() === b.name.trim().toLowerCase();

/**
 * Copy a race onto the character. Racial bonus rows from the previous race (by its name) are replaced; `previous` lets its senses go too.
 * Bonuses and senses of `replaced` standard traits (given up for alternates) are left off.
 */
export function applyRace(c: Character, r: DbRace, choice: Ability | null = null, previous?: DbRace, replaced: ReadonlySet<string> = new Set()): void {
  const previousName = c.info.race.trim().toLowerCase();
  const mods = raceAbilities(r, choice);
  for (const a of ABILITIES) c.abilities[a].racial = mods[a];
  c.info.race = r.name;
  c.info.size = r.size;
  if (r.speeds.land) c.speeds.base = r.speeds.land;
  for (const [mode, value] of Object.entries(r.speeds)) {
    if (mode === 'land') continue;
    const have = c.speeds.other.find((s) => s.mode === mode);
    if (have) have.value = value;
    else c.speeds.other.push({ ...make.otherSpeed(mode), value });
  }
  c.naturalArmor = r.naturalArmor;
  const fromRace = (source: string) => [previousName, r.name.toLowerCase()].includes(source.trim().toLowerCase());
  c.bonuses = c.bonuses.filter((b) => !(b.type === 'racial' || b.type === 'dodge') || !fromRace(b.source));
  for (const b of raceBonuses(r, replaced)) c.bonuses.push({ ...make.bonus(), key: b.key, value: b.value, type: b.type as BonusType, source: r.name });
  c.situational = c.situational.filter((n) => !fromRace(n.source));
  for (const n of raceNotes(r, replaced)) c.situational.push(make.situationalNote(n.key, n.text, r.name));
  const old = previous ? raceSenses(previous) : [];
  c.senses = c.senses.filter((s) => !old.some((o) => sameSense(o, s)));
  for (const s of raceSenses(r, replaced)) {
    const have = c.senses.find((x) => sameSense(x, s));
    if (have) have.range = Math.max(have.range, s.range);
    else c.senses.push(make.sense(s.name, s.range));
  }
  const known = new Set(c.info.languages.map((l) => l.toLowerCase()));
  for (const l of r.languages) if (!known.has(l.toLowerCase())) c.info.languages.push(l);
}

/** Standard traits the race dialog applies directly (ability modifiers, size, speed, languages, type). */
export const isAppliedTrait = (t: DbRaceTrait) => /^(ability scores? modifiers?|type|size|base speed|languages)\b/i.test(t.name);

export { usesPerDay };

/** The individual spells a racial trait grants (found when the data was imported). */
export const spellLikes = (t: { spells?: SpellLike[] }): SpellLike[] => t.spells ?? [];

/** Traits with limited uses (spell-like abilities, 1/day powers) also get Special Abilities. */
export const isSpecialAbilityTrait = (t: DbRaceTrait) => usesPerDay(t.text) > 0 || /\bspell-like\b/i.test(t.name);

export const raceTrait = (t: DbRaceTrait): Trait => ({ ...make.trait('racial'), name: t.name, description: t.text });

export function raceSpecialAbility(t: { name: string; text: string }, race: string): SpecialAbility {
  const n = usesPerDay(t.text);
  const uses: UseCounter[] = n ? [{ ...make.useCounter(), max: n, per: 'day' }] : [];
  return { ...make.specialAbility(), name: t.name, source: race, notes: t.text, uses };
}

/** One Special Ability per spell a trait grants. */
export function spellSpecialAbility(spell: SpellLike, trait: string, race: string): SpecialAbility {
  const uses: UseCounter[] = spell.perDay ? [{ ...make.useCounter(), max: spell.perDay, per: 'day' }] : [];
  const how = spell.mode === 'day' ? 'Spell-like ability' : `Spell-like ability, ${spell.mode}`;
  return { ...make.specialAbility(), name: spell.name, source: race, notes: `${how} from ${trait}.`, uses };
}

/** The Special Abilities a trait adds: one per spell, else a single one for other limited-use powers. */
export function traitSpecialAbilities(t: { name: string; text: string; spells?: SpellLike[] }, race: string): SpecialAbility[] {
  const spells = spellLikes(t);
  if (spells.length) return spells.map((sp) => spellSpecialAbility(sp, t.name, race));
  return isSpecialAbilityTrait({ ...t, group: '' }) ? [raceSpecialAbility(t, race)] : [];
}

const onSheet = (c: Character, t: { name: string }) => c.traits.some((x) => x.kind === 'racial' && sameName(x.name, t.name));

/** Put a racial trait on the sheet (always in Traits), with any spells or limited-use powers it grants in Special Abilities. */
export function addRacialTrait(c: Character, race: string, t: DbRaceTrait): void {
  if (!onSheet(c, t)) c.traits.push(raceTrait(t));
  for (const sa of traitSpecialAbilities(t, race)) if (!c.specialAbilities.some((x) => sameName(x.name, sa.name))) c.specialAbilities.push(sa);
}

/** Take a racial trait off the sheet, along with the Special Abilities it added. */
export function removeRacialTrait(c: Character, race: string, t: { name: string; text: string; spells?: SpellLike[] }): void {
  const names = traitSpecialAbilities(t, race).map((x) => x.name);
  // Older sheets kept limited-use traits only in Special Abilities, under the trait's own name.
  names.push(t.name);
  c.traits = c.traits.filter((x) => !(x.kind === 'racial' && sameName(x.name, t.name)));
  c.specialAbilities = c.specialAbilities.filter((x) => !(names.some((n) => sameName(n, x.name)) && sameName(x.source, race)));
}
