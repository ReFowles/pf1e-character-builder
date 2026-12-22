import { ABILITIES, type ClassDef } from '../model/types';
import { opts, type SelectOption } from './Select.svelte';

export const UNNAMED_CLASS = 'Unnamed class';

export const classLabel = (k: Pick<ClassDef, 'name'>) => k.name || UNNAMED_CLASS;

export function classOptions<B = never>(classes: ClassDef[], blank?: SelectOption<B>): SelectOption<string | B>[] {
  const list: SelectOption<string | B>[] = classes.map((k) => ({ value: k.id, label: classLabel(k) }));
  return blank ? [blank, ...list] : list;
}

export const ABILITY_OPTIONS = opts(ABILITIES, (a) => a.toUpperCase());
