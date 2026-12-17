import { describe, expect, it } from 'vitest';
import { initLeague, leagueReducer } from '../features/streak/leagueReducer';
import { CLUB, SEED_MATCHES, SEED_TABLE } from '../features/streak/seed';
import { nextFixture, playFixture } from '../features/streak/simulate';
import { describeStreak } from './streakSummary';

const start = initLeague(SEED_MATCHES, SEED_TABLE);
const play = (outcome: 'W' | 'L') => leagueReducer(start, { type: 'result', match: playFixture(nextFixture(start, CLUB), CLUB, outcome) });

describe('describeStreak', () => {
  it('states the run, the position and the gap', () => {
    expect(describeStreak(start)).toMatch(/^Man Dan FC have lost 5 league matches in a row\. They are 9th of 10 after matchday 11, \d+ points? from safety\.$/);
  });

  it('follows new results', () => {
    expect(describeStreak(play('L'))).toContain('lost 6 league matches in a row');
    expect(describeStreak(play('W'))).toContain('are not on a losing run');
  });
});
