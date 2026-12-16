import { describe, expect, it } from 'vitest';
import { replacements } from './progression.ts';

const base = [
  { name: 'Arcanist Exploits', levels: [1, 3, 5, 7, 9, 11, 13, 15, 17, 19] },
  { name: 'Magical Supremacy', levels: [20] },
  { name: 'Uncanny Dodge', levels: [2] },
  { name: 'Improved Uncanny Dodge', levels: [5] },
  { name: 'Rage Powers', levels: [2, 4, 6, 8] },
  { name: 'Armor Training', levels: [3, 7, 11, 15] },
  { name: 'Magus Arcana', levels: [3, 6, 9] },
];

describe('archetype replacements', () => {
  it('limits a replacement to the levels the text names', () => {
    expect(replacements('<p>This ability replaces the arcanist exploit gained at 3rd level.</p>', base)).toEqual([{ name: 'Arcanist Exploits', levels: [3] }]);
    expect(replacements('This ability replaces armor training 1 and 2.', base)).toEqual([{ name: 'Armor Training', levels: [3, 7] }]);
  });

  it('keeps the levels with their own feature when a sentence names several', () => {
    expect(replacements('This ability replaces the arcanist exploits gained at 1st, 3rd, 9th, and 15th levels, as well as magical supremacy.', base)).toEqual([
      { name: 'Arcanist Exploits', levels: [1, 3, 9, 15] },
      { name: 'Magical Supremacy' },
    ]);
    expect(replacements('This ability replaces uncanny dodge, improved uncanny dodge, and the 2nd- and 8th-level rage powers.', base)).toEqual([
      { name: 'Uncanny Dodge' },
      { name: 'Improved Uncanny Dodge' },
      { name: 'Rage Powers', levels: [2, 8] },
    ]);
  });

  it('leaves levels that belong to no named feature out', () => {
    expect(replacements('This ability replaces the deeds gained at 1st and 7th level, uncanny dodge, and magical supremacy.', base)).toEqual([{ name: 'Uncanny Dodge' }, { name: 'Magical Supremacy' }]);
  });

  it('ignores a choice the character can make in place of a feature', () => {
    expect(replacements('At 12th level, the hexcrafter may select a hex in place of a magus arcana.', base)).toEqual([]);
    expect(replacements('She gains a hex in place of the magus arcana gained at 3rd level.', base)).toEqual([{ name: 'Magus Arcana', levels: [3] }]);
  });
});
