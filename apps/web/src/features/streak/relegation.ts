import type { Match, StandingRow } from './schemas';
import { RELEGATION_SPOTS } from './seed';

export const goalDifference = (r: StandingRow) => r.goalsFor - r.goalsAgainst;

/** League order: points, goal difference, goals scored, then name (stable, deterministic). */
export function compareRows(a: StandingRow, b: StandingRow): number {
  return (
    b.points - a.points ||
    goalDifference(b) - goalDifference(a) ||
    b.goalsFor - a.goalsFor ||
    a.club.localeCompare(b.club)
  );
}

export function rankTable(table: readonly StandingRow[]): StandingRow[] {
  return [...table].sort(compareRows);
}

/**
 * Pure: adds (sign 1) or removes (sign -1) one played result from the table.
 * Rows for clubs not in the table are left alone; non-played matches change nothing.
 */
export function applyResult(table: readonly StandingRow[], m: Match, sign: 1 | -1 = 1): StandingRow[] {
  if (m.status !== 'played' || m.homeGoals === null || m.awayGoals === null) return [...table];
  const sides = new Map([
    [m.home, [m.homeGoals, m.awayGoals] as const],
    [m.away, [m.awayGoals, m.homeGoals] as const],
  ]);
  return table.map((r) => {
    const side = sides.get(r.club);
    if (!side) return r;
    const [f, a] = side;
    const won = f > a ? sign : 0;
    const drawn = f === a ? sign : 0;
    const lost = f < a ? sign : 0;
    return {
      ...r,
      played: r.played + sign,
      won: r.won + won,
      drawn: r.drawn + drawn,
      lost: r.lost + lost,
      goalsFor: r.goalsFor + sign * f,
      goalsAgainst: r.goalsAgainst + sign * a,
      points: r.points + 3 * won + drawn,
    };
  });
}

/** The table as it stood before `matchday` (its played results removed). */
export function tableBefore(table: readonly StandingRow[], matches: readonly Match[], matchday: number): StandingRow[] {
  return matches.filter((m) => m.matchday === matchday).reduce<StandingRow[]>((t, m) => applyResult(t, m, -1), [...table]);
}

export interface RelegationDelta {
  club: string;
  /** 1-based league position. */
  position: number;
  of: number;
  inDropZone: boolean;
  /** Position of the last safe place (e.g. 7th of 10 with three going down). */
  safePosition: number;
  /**
   * Points relative to the line: in the zone, points behind the last safe club (≥ 0);
   * outside it, points clear of the top drop-zone club (≥ 0).
   */
  gap: number;
  previousPosition: number | null;
  /** Places gained since the previous table (negative = dropped); null without one. */
  delta: number | null;
}

export interface RelegationOptions {
  previous?: readonly StandingRow[] | undefined;
  relegationSpots?: number;
}

/** Pure: where `club` stands relative to the drop zone. Returns null when the club is not in the table. */
export function relegationDelta(table: readonly StandingRow[], club: string, opts: RelegationOptions = {}): RelegationDelta | null {
  const ranked = rankTable(table);
  const index = ranked.findIndex((r) => r.club === club);
  const row = ranked[index];
  if (!row) return null;
  const spots = Math.min(Math.max(opts.relegationSpots ?? RELEGATION_SPOTS, 0), ranked.length);
  const safePosition = ranked.length - spots;
  const position = index + 1;
  const inDropZone = position > safePosition;
  const lastSafe = ranked[safePosition - 1];
  const topOfZone = ranked[safePosition];
  const gap = inDropZone ? (lastSafe ? lastSafe.points - row.points : 0) : topOfZone ? row.points - topOfZone.points : 0;

  const prevIndex = opts.previous ? rankTable(opts.previous).findIndex((r) => r.club === club) : -1;
  const previousPosition = prevIndex === -1 ? null : prevIndex + 1;
  return {
    club,
    position,
    of: ranked.length,
    inDropZone,
    safePosition,
    gap,
    previousPosition,
    delta: previousPosition === null ? null : previousPosition - position,
  };
}
