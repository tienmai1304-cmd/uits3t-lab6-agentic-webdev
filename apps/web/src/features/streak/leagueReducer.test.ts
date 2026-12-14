import { describe, expect, it } from 'vitest';
import { computeStreak } from './computeStreak';
import { initLeague, leagueReducer } from './leagueReducer';
import { relegationDelta } from './relegation';
import { CLUB, SEED_MATCHES, SEED_REACTIONS, SEED_TABLE } from './seed';
import { nextFixture, playFixture } from './simulate';

const start = () => initLeague(SEED_MATCHES, SEED_TABLE, SEED_REACTIONS);

describe('leagueReducer', () => {
  it('a live loss on matchday 12 extends the streak and updates the table once', () => {
    const s0 = start();
    const fixture = nextFixture(s0, CLUB);
    expect(fixture).toMatchObject({ matchday: 12, home: CLUB, away: 'Saltmarsh FC', status: 'scheduled' });
    const loss = playFixture(fixture, CLUB, 'L');
    const s1 = leagueReducer(s0, { type: 'result', match: loss });

    expect(computeStreak(s1.matches, CLUB).current).toBe(6);
    expect(s1.matchday).toBe(12);
    expect(s1.previous).toBe(s0.table);
    expect(s1.table.find((r) => r.club === 'Saltmarsh FC')).toMatchObject({ points: 8, played: 12 });
    expect(s1.matches.filter((m) => m.id === fixture.id)).toHaveLength(1);
    expect(s1.latest).toBe(loss);

    // A realtime echo of the same result is ignored.
    expect(leagueReducer(s1, { type: 'result', match: loss })).toBe(s1);
  });

  it('a draw resets the streak; scheduled/postponed payloads are ignored', () => {
    const s0 = start();
    const draw = playFixture(nextFixture(s0, CLUB), CLUB, 'D');
    expect(computeStreak(leagueReducer(s0, { type: 'result', match: draw }).matches, CLUB).current).toBe(0);
    expect(leagueReducer(s0, { type: 'result', match: nextFixture(s0, CLUB) })).toBe(s0);
  });

  it('after the last scheduled fixture the simulator invents the next matchday', () => {
    let s = start();
    s = leagueReducer(s, { type: 'result', match: playFixture(nextFixture(s, CLUB), CLUB, 'L') });
    const md13 = nextFixture(s, CLUB);
    expect(md13).toMatchObject({ matchday: 13, status: 'scheduled' });
    expect([md13.home, md13.away]).toContain(CLUB);
    expect(Date.parse(md13.kickoff)).toBeGreaterThan(Date.parse(SEED_MATCHES.at(-1)!.kickoff));
    s = leagueReducer(s, { type: 'result', match: playFixture(md13, CLUB, 'L') });
    expect(computeStreak(s.matches, CLUB).current).toBe(7);
    expect(relegationDelta(s.table, CLUB, { previous: s.previous })?.position).toBeGreaterThanOrEqual(9);
  });

  it('dedupes reactions by id and puts new ones first', () => {
    const s0 = start();
    const r = { ...SEED_REACTIONS[0]!, id: 'live-1' };
    const s1 = leagueReducer(s0, { type: 'reaction', reaction: r });
    expect(s1.reactions[0]).toBe(r);
    expect(leagueReducer(s1, { type: 'reaction', reaction: r })).toBe(s1);
  });
});
