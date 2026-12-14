import { applyResult, tableBefore } from './relegation';
import type { FanReaction, Match, StandingRow } from './schemas';

export interface LeagueState {
  matches: Match[];
  table: StandingRow[];
  /** Table before the latest played matchday (for the movement arrows). */
  previous: StandingRow[];
  /** Latest played matchday. */
  matchday: number;
  reactions: FanReaction[];
  /** Last applied live result, for the announcement line. */
  latest: Match | null;
}

export type LeagueAction = { type: 'result'; match: Match } | { type: 'reaction'; reaction: FanReaction };

const latestPlayed = (matches: readonly Match[]) =>
  Math.max(0, ...matches.filter((m) => m.status === 'played').map((m) => m.matchday));

export function initLeague(matches: readonly Match[], table: readonly StandingRow[], reactions: readonly FanReaction[] = []): LeagueState {
  const matchday = latestPlayed(matches);
  return {
    matches: [...matches],
    table: [...table],
    previous: tableBefore(table, matches, matchday),
    matchday,
    reactions: [...reactions],
    latest: null,
  };
}

/**
 * Pure. A played result is applied once per match id (realtime echoes and
 * double clicks are ignored); a new matchday moves `previous` forward.
 */
export function leagueReducer(state: LeagueState, action: LeagueAction): LeagueState {
  switch (action.type) {
    case 'result': {
      const m = action.match;
      if (m.status !== 'played') return state;
      const existing = state.matches.find((x) => x.id === m.id);
      if (existing?.status === 'played') return state;
      const newMatchday = m.matchday > state.matchday;
      return {
        ...state,
        matches: existing ? state.matches.map((x) => (x.id === m.id ? m : x)) : [...state.matches, m],
        previous: newMatchday ? state.table : state.previous,
        table: applyResult(state.table, m),
        matchday: Math.max(state.matchday, m.matchday),
        latest: m,
      };
    }
    case 'reaction':
      if (state.reactions.some((r) => r.id === action.reaction.id)) return state;
      return { ...state, reactions: [action.reaction, ...state.reactions] };
  }
}
