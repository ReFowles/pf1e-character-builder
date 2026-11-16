// Copying a race from the rules data onto a character: ability modifiers, size,
// speeds, natural armor, flat racial bonuses and languages. Traits are added one
// at a time (or all at once) from the race dialog. Characters keep copies only;
// they never reference the database.
import type { DbAltRaceTrait, DbRace, DbRaceTrait } from '../db/types';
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

// --- Alternate racial traits ---------------------------------------------------

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The race's alternate traits the sheet has (in Traits as racial, or in Special Abilities). */
export const takenAlternates = (c: Character, r: DbRace): DbAltRaceTrait[] =>
  (r.alternates ?? []).filter((a) => c.traits.some((t) => t.kind === 'racial' && sameName(t.name, a.name)) || c.specialAbilities.some((x) => sameName(x.name, a.name)));

/** Standard trait names given up for the `taken` alternates. */
export const replacedTraits = (taken: DbAltRaceTrait[]): Set<string> => new Set(taken.flatMap((a) => a.replaces));

/** Put an alternate on the sheet (Traits, or Special Abilities when it has uses) and take off the standard traits it replaces. Returns the names removed. */
export function takeAlternate(c: Character, r: DbRace, a: DbAltRaceTrait): string[] {
  const t: DbRaceTrait = { name: a.name, group: 'Alternate Racial Traits', text: a.text };
  if (isSpecialAbilityTrait(t)) c.specialAbilities.push(raceSpecialAbility(t, r.name));
  else c.traits.push(raceTrait(t));
  const gone = (name: string) => a.replaces.some((x) => sameName(x, name));
  const removed = [...c.traits.filter((t) => t.kind === 'racial' && gone(t.name)), ...c.specialAbilities.filter((x) => gone(x.name))].map((x) => x.name);
  c.traits = c.traits.filter((t) => !(t.kind === 'racial' && gone(t.name)));
  c.specialAbilities = c.specialAbilities.filter((x) => !gone(x.name));
  return removed;
}

/** Take an alternate back off the sheet. */
export function dropAlternate(c: Character, a: DbAltRaceTrait): void {
  c.traits = c.traits.filter((t) => !(t.kind === 'racial' && sameName(t.name, a.name)));
  c.specialAbilities = c.specialAbilities.filter((x) => !sameName(x.name, a.name));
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

const TIMES: Record<string, number> = { once: 1, twice: 2, thrice: 3 };

/** Uses per day a trait mentions ("once per day", "3/day"), or 0. */
export function usesPerDay(text: string): number {
  const m = /\b(once|twice|thrice|\d+)\s*(?:times\s*)?(?:\/|per\s+)day\b/i.exec(text);
  if (!m) return 0;
  return TIMES[m[1].toLowerCase()] ?? Number(m[1]);
}

/** Traits with limited uses (spell-like abilities, 1/day powers) belong in Special Abilities. */
export const isSpecialAbilityTrait = (t: DbRaceTrait) => usesPerDay(t.text) > 0 || /\bspell-like\b/i.test(t.name);

export const raceTrait = (t: DbRaceTrait): Trait => ({ ...make.trait('racial'), name: t.name, description: t.text });

export function raceSpecialAbility(t: DbRaceTrait, race: string): SpecialAbility {
  const n = usesPerDay(t.text);
  const uses: UseCounter[] = n ? [{ ...make.useCounter(), max: n, per: 'day' }] : [];
  return { ...make.specialAbility(), name: t.name, source: race, notes: t.text, uses };
}
