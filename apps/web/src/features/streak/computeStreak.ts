import type { Match } from './schemas';
import { CLUB } from './seed';

export type Outcome = 'W' | 'D' | 'L';

export interface Streak {
  /** Consecutive defeats up to and including the most recent played match. */
  current: number;
  /** Longest run of consecutive defeats in the season so far. */
  longest: number;
  /** Results of the last five played matches, oldest first. */
  form: Outcome[];
  /** Same five with their match ids (stable React keys). */
  recent: { id: string; outcome: Outcome }[];
  /** Id of the first defeat of the current streak, or null when not on a losing run. */
  currentSince: string | null;
  played: number;
}

/** The club's result in a played match, or null (not involved / not played). */
export function outcomeFor(m: Match, club: string): Outcome | null {
  if (m.status !== 'played' || m.homeGoals === null || m.awayGoals === null) return null;
  const [mine, theirs] = m.home === club ? [m.homeGoals, m.awayGoals] : m.away === club ? [m.awayGoals, m.homeGoals] : [null, null];
  if (mine === null || theirs === null) return null;
  return mine > theirs ? 'W' : mine < theirs ? 'L' : 'D';
}

/** Kick-off order; same kick-off falls back to matchday, then id, so the result never depends on input order. */
export function chronological(a: Match, b: Match): number {
  return a.kickoff.localeCompare(b.kickoff) || a.matchday - b.matchday || a.id.localeCompare(b.id);
}

/**
 * Pure: current and longest losing streak for `club`.
 * Postponed/scheduled matches are ignored (they neither extend nor break a run);
 * a draw or a win breaks it. Input may be unsorted and may include other clubs' matches.
 */
export function computeStreak(matches: readonly Match[], club: string = CLUB): Streak {
  const results = [...matches]
    .sort(chronological)
    .flatMap((m) => {
      const o = outcomeFor(m, club);
      return o ? [{ id: m.id, o }] : [];
    });

  let run = 0;
  let longest = 0;
  let since: string | null = null;
  for (const r of results) {
    if (r.o === 'L') {
      if (run === 0) since = r.id;
      run += 1;
      longest = Math.max(longest, run);
    } else {
      run = 0;
      since = null;
    }
  }
  const recent = results.slice(-5).map((r) => ({ id: r.id, outcome: r.o }));
  return { current: run, longest, form: recent.map((r) => r.outcome), recent, currentSince: since, played: results.length };
}
