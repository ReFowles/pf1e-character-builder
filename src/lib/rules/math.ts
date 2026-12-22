export function abilityMod(score: number): number {
  return Math.floor((score - 10) / 2);
}

export const round2 = (n: number) => Math.round(n * 100) / 100;
