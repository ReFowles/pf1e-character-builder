import { describe, expect, it } from 'vitest';
import classesJson from '../../../public/data/classes.json';
import featsJson from '../../../public/data/feats.json';
import traitsJson from '../../../public/data/traits.json';
import { compendiumEntries, searchCompendium } from './compendium';
import type { DbClass, DbFeat, DbTrait } from './types';

const classes = compendiumEntries('classes', classesJson as unknown as DbClass[]);
const feats = compendiumEntries('feats', featsJson as unknown as DbFeat[]);
const traits = compendiumEntries('traits', traitsJson as unknown as DbTrait[]);

describe('compendium search', () => {
  it('finds one name across kinds, each labelled', () => {
    const hits = searchCompendium([classes, feats, traits], 'stunning fist');
    expect(hits.map((h) => h.label)).toEqual(expect.arrayContaining(['Feat', 'Class feature']));
    // The feat itself comes before the monk feature of the same name.
    expect(hits.findIndex((h) => h.label === 'Feat')).toBeLessThan(hits.findIndex((h) => h.label === 'Class feature'));
  });

  it('describes a class with its features and a trait with its category', () => {
    const monk = classes.find((c) => c.name === 'Monk' && c.label === 'Class')!;
    expect(monk.meta).toContain('d8');
    expect(monk.parts.some((p) => p.name.startsWith('Ki Pool'))).toBe(true);
    const reactionary = traits.find((t) => t.name === 'Reactionary')!;
    expect(reactionary.meta).toBe('Combat');
    expect(reactionary.summary).toMatch(/initiative/i);
  });

  it('returns nothing for an empty query', () => {
    expect(searchCompendium([feats], '  ')).toEqual([]);
  });
});
