import type { Outcome } from './computeStreak';
import { rankTable } from './relegation';
import type { LeagueState } from './leagueReducer';
import type { Match } from './schemas';

const SCORES: Record<Outcome, [number, number]> = { W: [2, 1], D: [1, 1], L: [1, 2] };
const WEEK = 7 * 24 * 60 * 60 * 1000;

/** The club's next fixture: the scheduled one, or a synthetic one a week after the last match. */
export function nextFixture(state: LeagueState, club: string): Match {
  const scheduled = state.matches.find((m) => m.status === 'scheduled' && (m.home === club || m.away === club));
  if (scheduled) return scheduled;
  const opponents = rankTable(state.table).map((r) => r.club).filter((c) => c !== club);
  const matchday = state.matchday + 1;
  const opponent = opponents[matchday % opponents.length] ?? 'Opponent FC';
  const last = Math.max(...state.matches.map((m) => Date.parse(m.kickoff)));
  const home = matchday % 2 === 0;
  return {
    id: `md${matchday}-sim`,
    matchday,
    kickoff: new Date(last + WEEK).toISOString(),
    home: home ? club : opponent,
    away: home ? opponent : club,
    status: 'scheduled',
    homeGoals: null,
    awayGoals: null,
  };
}

/** Plays `fixture` with the given outcome for `club` (L = 1–2, D = 1–1, W = 2–1). */
export function playFixture(fixture: Match, club: string, outcome: Outcome): Match {
  const [mine, theirs] = SCORES[outcome];
  const home = fixture.home === club;
  return { ...fixture, status: 'played', homeGoals: home ? mine : theirs, awayGoals: home ? theirs : mine };
}
