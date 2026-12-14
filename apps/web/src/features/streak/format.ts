import type { Outcome } from './computeStreak';

export function ordinal(n: number): string {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  const suffix = teen ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th';
  return `${n}${suffix}`;
}

export const OUTCOME_WORD: Record<Outcome, string> = { W: 'won', D: 'drew', L: 'lost' };

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Text alternative for a movement arrow: "up 2 places", "down 1 place", "no change", "new". */
export function movementText(delta: number | null): string {
  if (delta === null) return 'no previous position';
  if (delta === 0) return 'no change';
  return `${delta > 0 ? 'up' : 'down'} ${plural(Math.abs(delta), 'place')}`;
}

export const movementArrow = (delta: number | null) => (delta === null || delta === 0 ? '–' : delta > 0 ? '▲' : '▼');
