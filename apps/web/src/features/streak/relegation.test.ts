import { describe, expect, it } from 'vitest';
import { applyResult, rankTable, relegationDelta, tableBefore } from './relegation';
import type { Match, StandingRow } from './schemas';
import { CLUB, SEED_MATCHES, SEED_TABLE } from './seed';

const row = (club: string, won: number, drawn: number, lost: number, goalsFor: number, goalsAgainst: number): StandingRow => ({
  club,
  played: won + drawn + lost,
  won,
  drawn,
  lost,
  goalsFor,
  goalsAgainst,
  points: 3 * won + drawn,
});

const result = (home: string, away: string, homeGoals: number, awayGoals: number): Match => ({
  id: `${home}-${away}`,
  matchday: 12,
  kickoff: '2026-12-19T08:00:00.000Z',
  home,
  away,
  status: 'played',
  homeGoals,
  awayGoals,
});

describe('rankTable tiebreaks', () => {
  it('level on points → goal difference decides', () => {
    const t = [row('A', 1, 0, 1, 2, 4), row('B', 1, 0, 1, 5, 3)];
    expect(rankTable(t).map((r) => r.club)).toEqual(['B', 'A']);
  });

  it('level on points and GD → goals scored, then name', () => {
    const t = [row('C', 1, 0, 1, 2, 2), row('B', 1, 0, 1, 4, 4), row('A', 1, 0, 1, 2, 2)];
    expect(rankTable(t).map((r) => r.club)).toEqual(['B', 'A', 'C']);
  });
});

describe('relegationDelta', () => {
  const league = [row('A', 5, 0, 0, 10, 0), row('B', 3, 0, 2, 6, 4), row('C', 2, 1, 2, 5, 5), row('D', 1, 2, 2, 3, 6), row('E', 1, 1, 3, 2, 8)];

  it('returns null when the club is missing', () => {
    expect(relegationDelta(league, 'Nobody FC', { relegationSpots: 2 })).toBeNull();
    expect(relegationDelta([], 'A')).toBeNull();
  });

  it('in the drop zone: gap is points behind the last safe club', () => {
    expect(relegationDelta(league, 'D', { relegationSpots: 2 })).toMatchObject({ position: 4, of: 5, inDropZone: true, safePosition: 3, gap: 2 });
  });

  it('level on points but below on goal difference is still in the zone with gap 0', () => {
    const t = [row('Safe', 1, 1, 1, 3, 3), row('Down', 1, 1, 1, 2, 4)];
    expect(relegationDelta(t, 'Down', { relegationSpots: 1 })).toMatchObject({ inDropZone: true, gap: 0 });
  });

  it('outside the zone: gap is the cushion over the top drop-zone club', () => {
    expect(relegationDelta(league, 'C', { relegationSpots: 2 })).toMatchObject({ inDropZone: false, gap: 2 });
  });

  it('no previous table → delta null; with one → places gained (+) or dropped (−)', () => {
    expect(relegationDelta(league, 'C', { relegationSpots: 2 })?.delta).toBeNull();
    const previous = [row('A', 4, 0, 0, 8, 0), row('C', 2, 1, 1, 5, 3), row('B', 2, 0, 2, 4, 4), row('D', 1, 1, 2, 3, 6), row('E', 1, 1, 2, 2, 6)];
    expect(relegationDelta(league, 'C', { relegationSpots: 2, previous })).toMatchObject({ previousPosition: 2, position: 3, delta: -1 });
    expect(relegationDelta(league, 'B', { relegationSpots: 2, previous })?.delta).toBe(1);
  });

  it('a club missing from the previous table has previousPosition null', () => {
    expect(relegationDelta(league, 'E', { previous: league.slice(0, 4) })).toMatchObject({ previousPosition: null, delta: null });
  });
});

describe('applyResult', () => {
  it('apply then revert is the identity, and non-played matches change nothing', () => {
    const m = result(CLUB, 'Saltmarsh FC', 1, 2);
    expect(applyResult(applyResult(SEED_TABLE, m), m, -1)).toEqual(SEED_TABLE);
    expect(applyResult(SEED_TABLE, { ...m, status: 'postponed', homeGoals: null, awayGoals: null })).toEqual(SEED_TABLE);
  });

  it('a draw gives both clubs one point', () => {
    const t = applyResult([row('A', 0, 0, 0, 0, 0), row('B', 0, 0, 0, 0, 0)], result('A', 'B', 2, 2));
    expect(t.map((r) => [r.points, r.drawn, r.goalsFor])).toEqual([[1, 1, 2], [1, 1, 2]]);
  });
});

describe('seed league', () => {
  const previous = tableBefore(SEED_TABLE, SEED_MATCHES, 11);

  it(`${CLUB} are 2nd from bottom, 4 points from safety, down one place since matchday 10`, () => {
    expect(relegationDelta(SEED_TABLE, CLUB, { previous })).toMatchObject({
      position: 9,
      of: 10,
      inDropZone: true,
      safePosition: 7,
      gap: 4,
      previousPosition: 8,
      delta: -1,
    });
  });

  it('a home defeat on matchday 12 keeps them 9th and the gap at 4', () => {
    const after = applyResult(SEED_TABLE, result(CLUB, 'Saltmarsh FC', 1, 2));
    expect(relegationDelta(after, CLUB, { previous: SEED_TABLE })).toMatchObject({ position: 9, gap: 4, delta: 0 });
  });
});
