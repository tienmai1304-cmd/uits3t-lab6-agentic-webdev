import { describe, expect, it } from 'vitest';
import { computeStreak, outcomeFor } from './computeStreak';
import type { Match } from './schemas';
import { CLUB, SEED_MATCHES } from './seed';

const US = 'Us FC';
let n = 0;
/** `r` is our score first: 'L 0-2' means we lost 0–2. */
function m(day: number, r: string, opts: { away?: boolean; status?: Match['status']; time?: string } = {}): Match {
  const id = `m${++n}`;
  const kickoff = `2026-10-${String(day).padStart(2, '0')}T${opts.time ?? '08:00'}:00.000Z`;
  const base = { id, matchday: day, kickoff, home: opts.away ? 'Them FC' : US, away: opts.away ? US : 'Them FC' };
  if (opts.status && opts.status !== 'played') return { ...base, status: opts.status, homeGoals: null, awayGoals: null };
  const [mine, theirs] = r.split(' ')[1]!.split('-').map(Number) as [number, number];
  return { ...base, status: 'played', homeGoals: opts.away ? theirs : mine, awayGoals: opts.away ? mine : theirs };
}

describe('computeStreak edge cases', () => {
  it('empty season → no streak', () => {
    expect(computeStreak([], US)).toEqual({ current: 0, longest: 0, form: [], recent: [], currentSince: null, played: 0 });
  });

  it('all wins → 0 / 0', () => {
    const s = computeStreak([m(1, 'W 1-0'), m(2, 'W 3-1', { away: true }), m(3, 'W 2-0')], US);
    expect(s).toMatchObject({ current: 0, longest: 0, form: ['W', 'W', 'W'] });
  });

  it('counts consecutive defeats home and away', () => {
    const s = computeStreak([m(1, 'W 1-0'), m(2, 'L 0-1', { away: true }), m(3, 'L 1-2'), m(4, 'L 0-3', { away: true })], US);
    expect(s).toMatchObject({ current: 3, longest: 3 });
  });

  it('a draw breaks the streak (and is not a defeat)', () => {
    const s = computeStreak([m(1, 'L 0-1'), m(2, 'L 0-2'), m(3, 'D 1-1'), m(4, 'L 0-1')], US);
    expect(s).toMatchObject({ current: 1, longest: 2, form: ['L', 'L', 'D', 'L'] });
  });

  it('a 0-0 draw also breaks it', () => {
    expect(computeStreak([m(1, 'L 0-1'), m(2, 'D 0-0')], US).current).toBe(0);
  });

  it('unsorted input gives the same answer as sorted input', () => {
    const season = [m(1, 'W 2-0'), m(2, 'L 0-1'), m(3, 'L 1-3'), m(4, 'D 2-2'), m(5, 'L 0-2'), m(6, 'L 1-2')];
    const shuffled = [season[4]!, season[0]!, season[5]!, season[2]!, season[3]!, season[1]!];
    expect(computeStreak(shuffled, US)).toEqual(computeStreak(season, US));
    expect(computeStreak(shuffled, US)).toMatchObject({ current: 2, longest: 2, currentSince: season[4]!.id });
  });

  it('a postponed match neither breaks nor extends a run', () => {
    const s = computeStreak([m(1, 'L 0-1'), m(2, '', { status: 'postponed' }), m(3, 'L 0-2'), m(4, '', { status: 'scheduled' })], US);
    expect(s).toMatchObject({ current: 2, longest: 2, played: 2 });
  });

  it('ties on kick-off date fall back to matchday, so input order cannot change the result', () => {
    const a = { ...m(1, 'W 1-0'), kickoff: '2026-10-10T08:00:00.000Z', matchday: 5 };
    const b = { ...m(1, 'L 0-1'), kickoff: '2026-10-10T08:00:00.000Z', matchday: 6 };
    expect(computeStreak([b, a], US)).toMatchObject({ current: 1, form: ['W', 'L'] });
    expect(computeStreak([a, b], US)).toMatchObject({ current: 1, form: ['W', 'L'] });
  });

  it('ignores other clubs’ matches and keeps only the last five in form', () => {
    const other: Match = { ...m(1, 'W 1-0'), home: 'X FC', away: 'Y FC' };
    expect(outcomeFor(other, US)).toBeNull();
    const season = [other, ...[1, 2, 3, 4, 5, 6, 7].map((d) => m(d, d % 2 ? 'L 0-1' : 'W 1-0'))];
    const s = computeStreak(season, US);
    expect(s.played).toBe(7);
    expect(s.form).toEqual(['L', 'W', 'L', 'W', 'L']);
  });

  it('seed: Man Dan FC are on a five-match losing run', () => {
    expect(computeStreak(SEED_MATCHES, CLUB)).toMatchObject({ current: 5, longest: 5, form: ['L', 'L', 'L', 'L', 'L'], played: 10 });
  });
});
