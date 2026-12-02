import { getContext, setContext } from 'svelte';

const KEY = Symbol('section');

/** Shared by a Section with its contents: structural controls show only while editing. */
export interface SectionContext {
  readonly editing: boolean;
  /** The section has an Edit toggle (so "use the pencil to add" hints make sense). */
  readonly editable: boolean;
  /** The section's id; absent outside a section. Subsections remember their state under it. */
  readonly id?: string;
}

export const setSectionContext = (ctx: SectionContext) => setContext(KEY, ctx);

/** Edit state of the enclosing section; outside a section everything is editable. */
export const useSection = (): SectionContext => getContext<SectionContext>(KEY) ?? { editing: true, editable: false };
