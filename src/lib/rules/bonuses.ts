import type { BonusType } from '../model/types';

export interface Bonus {
  key: string;
  value: number;
  type: BonusType;
  source: string;
  temp?: boolean;
  origin?: 'item' | 'macro';
}

export interface Part extends Bonus {
  applied: boolean;
}

export interface Total {
  total: number;
  parts: Part[];
}

export const bonus = (key: string, value: number, source: string, type: BonusType = 'untyped'): Bonus => ({ key, value, type, source });

export const STACKING_TYPES = new Set<BonusType>(['untyped', 'dodge', 'circumstance']);

export function stack(bonuses: Bonus[]): Total {
  const best = new Map<BonusType, Bonus>();
  for (const b of bonuses) {
    if (b.value <= 0 || STACKING_TYPES.has(b.type)) continue;
    const cur = best.get(b.type);
    if (!cur || b.value > cur.value) best.set(b.type, b);
  }
  let total = 0;
  const parts = bonuses
    .filter((b) => b.value !== 0)
    .map((b) => {
      const applied = b.value < 0 || STACKING_TYPES.has(b.type) || best.get(b.type) === b;
      if (applied) total += b.value;
      return { ...b, applied };
    });
  return { total, parts };
}

export class BonusSet {
  private byKey = new Map<string, Bonus[]>();

  add(...bonuses: Bonus[]) {
    for (const b of bonuses) {
      if (!b.key || !Number.isFinite(b.value) || b.value === 0) continue;
      const list = this.byKey.get(b.key) ?? [];
      list.push(b);
      this.byKey.set(b.key, list);
    }
  }

  all(): Bonus[] {
    return [...this.byKey.values()].flat();
  }

  list(keys: string[], filter?: (b: Bonus) => boolean): Bonus[] {
    const out = keys.flatMap((k) => this.byKey.get(k) ?? []);
    return filter ? out.filter(filter) : out;
  }

  total(keys: string[], filter?: (b: Bonus) => boolean): Total {
    return stack(this.list(keys, filter));
  }
}

