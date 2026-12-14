import { describe, expect, it } from 'vitest';
import { FanReactionSchema, MatchSchema, StandingRowSchema } from './schemas';
import { CLUB, SEED_MATCHES, SEED_REACTIONS, SEED_TABLE } from './seed';

const played = { id: 'm1', matchday: 1, kickoff: '2026-10-03T08:00:00.000Z', home: 'A FC', away: 'B FC', status: 'played', homeGoals: 1, awayGoals: 0 };

describe('streak schemas', () => {
  it('requires a score for played matches and forbids one otherwise', () => {
    expect(MatchSchema.safeParse(played).success).toBe(true);
    expect(MatchSchema.safeParse({ ...played, homeGoals: null }).success).toBe(false);
    expect(MatchSchema.safeParse({ ...played, status: 'postponed' }).success).toBe(false);
    expect(MatchSchema.safeParse({ ...played, status: 'postponed', homeGoals: null, awayGoals: null }).success).toBe(true);
    expect(MatchSchema.safeParse({ ...played, away: 'A FC' }).success).toBe(false);
    expect(MatchSchema.safeParse({ ...played, kickoff: 'Saturday' }).success).toBe(false);
  });

  it('keeps standings arithmetic honest', () => {
    const row = { club: 'A FC', played: 3, won: 1, drawn: 1, lost: 1, goalsFor: 2, goalsAgainst: 2, points: 4 };
    expect(StandingRowSchema.safeParse(row).success).toBe(true);
    expect(StandingRowSchema.safeParse({ ...row, points: 5 }).success).toBe(false);
    expect(StandingRowSchema.safeParse({ ...row, played: 4 }).success).toBe(false);
  });

  it('caps fan reactions at 140 characters', () => {
    const r = SEED_REACTIONS[0]!;
    expect(FanReactionSchema.safeParse({ ...r, text: 'x'.repeat(141) }).success).toBe(false);
  });
});

describe('seed league', () => {
  it('balances: Σ won = Σ lost and Σ goals for = Σ goals against', () => {
    const sum = (k: 'won' | 'lost' | 'goalsFor' | 'goalsAgainst') => SEED_TABLE.reduce((n, r) => n + r[k], 0);
    expect(sum('won')).toBe(sum('lost'));
    expect(sum('goalsFor')).toBe(sum('goalsAgainst'));
  });

  it(`${CLUB}'s row matches its own played fixtures`, () => {
    const mine = SEED_MATCHES.filter((m) => m.status === 'played' && (m.home === CLUB || m.away === CLUB));
    const goals = mine.map((m) => (m.home === CLUB ? [m.homeGoals!, m.awayGoals!] : [m.awayGoals!, m.homeGoals!]));
    const row = SEED_TABLE.find((r) => r.club === CLUB)!;
    expect(row.played).toBe(mine.length);
    expect(row.goalsFor).toBe(goals.reduce((n, [f]) => n + f!, 0));
    expect(row.goalsAgainst).toBe(goals.reduce((n, [, a]) => n + a!, 0));
    expect(row.won).toBe(goals.filter(([f, a]) => f! > a!).length);
    expect(row.lost).toBe(goals.filter(([f, a]) => f! < a!).length);
  });
});
