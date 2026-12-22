import type { CraftProject } from '../../lib/model/types';
import { craftCheck, craftSpeed } from '../../lib/rules/crafting';
import { app } from '../../lib/state.svelte';

export const craftSkills = () => app.char.skills.filter((s) => s.skill === 'spellcraft' || s.skill === 'craft' || s.skill === 'profession');

export function skillFor(p?: Pick<CraftProject, 'skillId'>) {
  const rows = craftSkills();
  return rows.find((s) => s.id === p?.skillId) ?? rows.find((s) => s.id === app.char.crafting.skillId) ?? rows.find((s) => s.skill === 'spellcraft') ?? rows[0];
}

export const checkFor = (p?: Pick<CraftProject, 'skillId'>) => craftCheck(app.d.skills[skillFor(p)?.id ?? '']?.breakdown, app.d.craftBonuses);

export const skillLabel = (id: string | undefined) => (id && app.d.skills[id]?.label) || 'No crafting skill';

export const pace = () => craftSpeed(app.char.crafting.steps);
