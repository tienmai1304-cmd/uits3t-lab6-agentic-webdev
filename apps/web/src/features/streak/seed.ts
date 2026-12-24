import { FanReactionListSchema, MatchListSchema, TableSchema, type Match } from './schemas';

/**
 * Fictional league data for /homework/3. No real clubs, players or fans.
 * Table is after matchday 11; matchday 12 (Man Dan FC v Saltmarsh FC) is scheduled
 * and is what the realtime demo "plays".
 */
export const CLUB = 'Man Dan FC';
/** Bottom three go down, so 7th is the first safe place in a 10-club league. */
export const RELEGATION_SPOTS = 3;

const kickoff = (matchday: number) => new Date(Date.UTC(2026, 9, 3 + 7 * (matchday - 1), 8)).toISOString();

type Fixture = [matchday: number, home: string, away: string, homeGoals: number | null, awayGoals: number | null, status?: Match['status']];

const FIXTURES: Fixture[] = [
  // Man Dan FC, matchdays 1–12
  [1, CLUB, 'Northgate Town', 2, 1],
  [2, 'Lotus City', CLUB, 1, 1],
  [3, CLUB, 'Riverside Rovers', 0, 2],
  [4, 'Saltmarsh FC', CLUB, 0, 1],
  [5, CLUB, 'Meadowbank Rangers', 0, 0],
  [6, 'Kingsfield Albion', CLUB, null, null, 'postponed'],
  [7, CLUB, 'Harbour Athletic', 1, 3],
  [8, 'Ironbridge United', CLUB, 1, 0],
  [9, CLUB, 'Highland Wanderers', 2, 4],
  [10, CLUB, 'Lotus City', 1, 2],
  [11, 'Riverside Rovers', CLUB, 3, 0],
  [12, CLUB, 'Saltmarsh FC', null, null, 'scheduled'],
  // The rest of matchday 11 (used to rebuild the matchday-10 table for the delta)
  [11, 'Highland Wanderers', 'Lotus City', 2, 2],
  [11, 'Harbour Athletic', 'Saltmarsh FC', 1, 0],
  [11, 'Kingsfield Albion', 'Northgate Town', 3, 0],
  [11, 'Meadowbank Rangers', 'Ironbridge United', 0, 1],
];

const slug = (s: string) => s.toLowerCase().replace(/[^a-z]+/g, '-');

export const SEED_MATCHES: Match[] = MatchListSchema.parse(
  FIXTURES.map(([matchday, home, away, homeGoals, awayGoals, status]) => ({
    id: `md${matchday}-${slug(home)}-${slug(away)}`,
    matchday,
    kickoff: kickoff(matchday),
    home,
    away,
    status: status ?? 'played',
    homeGoals,
    awayGoals,
  })),
);

type Row = [club: string, won: number, drawn: number, lost: number, goalsFor: number, goalsAgainst: number];

/** After matchday 11. Σ won = Σ lost, Σ goalsFor = Σ goalsAgainst (checked in tests). */
const ROWS: Row[] = [
  ['Riverside Rovers', 7, 3, 1, 22, 9],
  ['Highland Wanderers', 6, 3, 2, 19, 11],
  ['Harbour Athletic', 5, 4, 2, 17, 11],
  ['Lotus City', 5, 3, 3, 16, 13],
  ['Ironbridge United', 4, 4, 3, 13, 12],
  ['Meadowbank Rangers', 3, 4, 4, 11, 13],
  ['Northgate Town', 3, 3, 5, 12, 15],
  ['Kingsfield Albion', 3, 2, 5, 10, 14],
  [CLUB, 2, 2, 6, 8, 17],
  ['Saltmarsh FC', 1, 2, 8, 7, 20],
];

export const SEED_TABLE = TableSchema.parse(
  ROWS.map(([club, won, drawn, lost, goalsFor, goalsAgainst]) => ({
    club,
    played: won + drawn + lost,
    won,
    drawn,
    lost,
    goalsFor,
    goalsAgainst,
    points: 3 * won + drawn,
  })),
);

const md11 = SEED_MATCHES.find((m) => m.matchday === 11 && m.away === CLUB)?.id ?? 'md11';

export const SEED_REACTIONS = FanReactionListSchema.parse([
  { id: 'r1', matchId: md11, author: 'northstand_ultra', mood: 'furious', text: 'Five in a row. The coach has run out of formations.', postedAt: '2026-12-12T10:05:00.000Z' },
  { id: 'r2', matchId: md11, author: 'season_ticket_47', mood: 'resigned', text: 'Booked the train home before half-time. No regrets.', postedAt: '2026-12-12T10:12:00.000Z' },
  { id: 'r3', matchId: md11, author: 'away_end_choir', mood: 'gallows', text: 'At least our keeper got plenty of touches.', postedAt: '2026-12-12T10:20:00.000Z' },
  { id: 'r4', matchId: md11, author: 'tactics_notebook', mood: 'resigned', text: '0 shots on target. xG 0.31. The numbers agree with your eyes.', postedAt: '2026-12-12T10:31:00.000Z' },
  { id: 'r5', matchId: md11, author: 'eternal_optimist', mood: 'hopeful', text: 'Saltmarsh at home next. This is the one. Probably.', postedAt: '2026-12-12T10:45:00.000Z' },
]);
