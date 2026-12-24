import { computeStreak } from '../features/streak/computeStreak';
import { ordinal, plural } from '../features/streak/format';
import type { LeagueState } from '../features/streak/leagueReducer';
import { relegationDelta } from '../features/streak/relegation';
import { CLUB, RELEGATION_SPOTS } from '../features/streak/seed';

/** The tracker in one or two sentences: used on the home page and by the summarize_streak agent tool. */
export function describeStreak(league: LeagueState): string {
  const streak = computeStreak(league.matches, CLUB);
  const place = relegationDelta(league.table, CLUB, { previous: league.previous, relegationSpots: RELEGATION_SPOTS });
  const run = streak.current === 0 ? `${CLUB} are not on a losing run` : `${CLUB} have lost ${plural(streak.current, 'league match', 'league matches')} in a row`;
  if (!place) return `${run}.`;
  const gap = `${plural(place.gap, 'point')} ${place.inDropZone ? 'from safety' : 'above the relegation zone'}`;
  return `${run}. They are ${ordinal(place.position)} of ${place.of} after matchday ${league.matchday}, ${gap}.`;
}
