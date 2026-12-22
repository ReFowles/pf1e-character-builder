import type { Action } from 'svelte/action';
import { app } from '../state.svelte';

const fullKey = (node: HTMLElement, key: string) => `${node.closest('[data-section]')?.getAttribute('data-section') ?? 'page'}:${key}`;

export const keepSize: Action<HTMLTextAreaElement, string> = (node, key) => {
  let current = $state(key);
  $effect(() => {
    const h = app.char.ui.textSizes[fullKey(node, current)];
    node.style.height = h ? `${h}px` : '';
    node.style.width = '';
  });
  let start = 0;
  const up = () => {
    window.removeEventListener('pointerup', up);
    const h = node.offsetHeight;
    node.style.width = '';
    if (start && h !== start) app.char.ui.textSizes[fullKey(node, current)] = h;
    start = 0;
  };
  const down = () => {
    start = node.offsetHeight;
    window.addEventListener('pointerup', up);
  };
  node.addEventListener('pointerdown', down);
  return {
    update(next) {
      current = next;
    },
    destroy() {
      node.removeEventListener('pointerdown', down);
      window.removeEventListener('pointerup', up);
    },
  };
};

export const hasSavedSizes = (sectionId: string) => Object.keys(app.char.ui.textSizes).some((k) => k.startsWith(`${sectionId}:`));

export function resetSizes(sectionId: string) {
  const sizes = app.char.ui.textSizes;
  for (const k of Object.keys(sizes)) if (k.startsWith(`${sectionId}:`)) delete sizes[k];
}
