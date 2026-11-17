// Shared pools (ki, grit, arcane pool) live in Readiness as Resources. Special
// abilities that draw on one carry a PoolCost and spend from it; the pool keeps
// the only count.
import type { Character, PoolCost, Resource } from '../model/types';

export interface PoolState {
  resource: Resource;
  max: number;
  left: number;
}

/** A pool and what's left of it (max from `maxes`, i.e. `derive().resources`); null when the resource is gone. */
export function poolState(c: Character, maxes: Record<string, number>, resourceId: string): PoolState | null {
  const resource = c.resources.find((r) => r.id === resourceId);
  if (!resource) return null;
  const max = maxes[resource.id] ?? resource.max;
  return { resource, max, left: Math.max(0, max - resource.used) };
}

/** Spend a cost from its pool. Returns false (and spends nothing) when the pool is missing or can't cover it. */
export function payCost(c: Character, maxes: Record<string, number>, cost: PoolCost): boolean {
  const pool = poolState(c, maxes, cost.resourceId);
  if (!pool || cost.amount < 0 || pool.left < cost.amount) return false;
  pool.resource.used += cost.amount;
  return true;
}

/** Refill every pool (a new day). */
export function refillPools(c: Character): void {
  for (const r of c.resources) r.used = 0;
}
