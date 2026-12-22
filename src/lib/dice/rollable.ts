import type { Action } from 'svelte/action';
import { fmt } from '../ui/format';
import { roll } from './rolls.svelte';
import type { RollPart } from './roll';

export interface RollableOptions {
  title: string;
  bonus?: number;
  parts?: RollPart[];
  sides?: number;
  subtitle?: string;
  roll?: () => void;
  disabled?: boolean;
  extras?: { label: string; notation: string }[];
  tip?: string;
}

export const rollable: Action<HTMLElement, RollableOptions> = (node, opts) => {
  let current = opts;
  const apply = () => {
    const on = !current.disabled;
    node.classList.toggle('rollable', on);
    if (on) {
      node.setAttribute('role', 'button');
      node.setAttribute('tabindex', '0');
      node.setAttribute('aria-label', `Roll ${current.title}`);
      node.title = current.tip ? `${current.tip}\n\nClick to roll` : `Roll ${current.title}`;
    } else {
      node.removeAttribute('role');
      node.removeAttribute('tabindex');
      node.removeAttribute('aria-label');
      if (current.tip) node.title = current.tip;
      else node.removeAttribute('title');
    }
  };
  const fire = (e: Event) => {
    if (current.disabled) return;
    e.preventDefault();
    e.stopPropagation();
    if (current.roll) return current.roll();
    void roll({ title: current.title, subtitle: current.subtitle, notation: `1d${current.sides ?? 20}${fmt(current.bonus ?? 0)}`, parts: current.parts, extras: current.extras });
  };
  const key = (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') fire(e);
  };
  node.addEventListener('click', fire);
  node.addEventListener('keydown', key);
  apply();
  return {
    update(next) {
      current = next;
      apply();
    },
    destroy() {
      node.removeEventListener('click', fire);
      node.removeEventListener('keydown', key);
    },
  };
};
