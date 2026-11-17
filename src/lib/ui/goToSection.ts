import { tick } from 'svelte';
import { SECTION_BY_ID } from '../sections';
import { app } from '../state.svelte';

/** Switch to a section's tab and scroll it into view. */
export async function goToSection(section: string) {
  const tab = SECTION_BY_ID[section]?.tab;
  if (tab && app.tab !== tab) app.setTab(tab);
  await tick();
  document.querySelector(`[data-section="${section}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
