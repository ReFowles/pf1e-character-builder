import { getContext, setContext } from 'svelte';

const KEY = Symbol('section');

export interface SectionContext {
  readonly editing: boolean;
  readonly editable: boolean;
  readonly id?: string;
}

export const setSectionContext = (ctx: SectionContext) => setContext(KEY, ctx);

export const useSection = (): SectionContext => getContext<SectionContext>(KEY) ?? { editing: true, editable: false };
