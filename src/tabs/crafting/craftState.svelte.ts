// What both Crafting sections read: the skill rows that can craft, the check for one, and the pace.
import type { CraftProject } from '../../lib/model/types';
import { craftCheck, craftSpeed } from '../../lib/rules/crafting';
import { app } from '../../lib/state.svelte';

/** Skill rows a crafter rolls: Spellcraft, and every Craft and Profession row. */
export const craftSkills = () => app.char.skills.filter((s) => s.skill === 'spellcraft' || s.skill === 'craft' || s.skill === 'profession');

/** The skill row for a project: its own, else the tab's, else Spellcraft, else the first there is. */
export function skillFor(p?: Pick<CraftProject, 'skillId'>) {
  const rows = craftSkills();
  return rows.find((s) => s.id === p?.skillId) ?? rows.find((s) => s.id === app.char.crafting.skillId) ?? rows.find((s) => s.skill === 'spellcraft') ?? rows[0];
}

/** The crafting check with that skill: its bonuses and the crafting-only ones, stacked. */
export const checkFor = (p?: Pick<CraftProject, 'skillId'>) => craftCheck(app.d.skills[skillFor(p)?.id ?? '']?.breakdown, app.d.craftBonuses);

export const skillLabel = (id: string | undefined) => (id && app.d.skills[id]?.label) || 'No crafting skill';

export const pace = () => craftSpeed(app.char.crafting.steps);
