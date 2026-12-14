import { z } from 'zod';

/** Fictional clubs only (HW 3 contract). */
export const ClubName = z.string().trim().min(2).max(40);

export const MatchStatus = z.enum(['played', 'postponed', 'scheduled']);
export type MatchStatus = z.infer<typeof MatchStatus>;

const Goals = z.number().int().min(0).max(30).nullable();

/**
 * One league fixture. Goals are required once played and forbidden otherwise,
 * so a postponed or scheduled match can never be counted as a result.
 */
export const MatchSchema = z
  .object({
    id: z.string().min(1),
    matchday: z.number().int().positive(),
    kickoff: z.iso.datetime(),
    home: ClubName,
    away: ClubName,
    status: MatchStatus,
    homeGoals: Goals,
    awayGoals: Goals,
  })
  .superRefine((m, ctx) => {
    if (m.home === m.away) ctx.addIssue({ code: 'custom', path: ['away'], message: 'A club cannot play itself' });
    const scored = m.homeGoals !== null && m.awayGoals !== null;
    if (m.status === 'played' && !scored) ctx.addIssue({ code: 'custom', path: ['homeGoals'], message: 'A played match needs a score' });
    if (m.status !== 'played' && (m.homeGoals !== null || m.awayGoals !== null)) {
      ctx.addIssue({ code: 'custom', path: ['status'], message: `A ${m.status} match has no score` });
    }
  });
export type Match = z.infer<typeof MatchSchema>;

const Count = z.number().int().min(0);

export const StandingRowSchema = z
  .object({
    club: ClubName,
    played: Count,
    won: Count,
    drawn: Count,
    lost: Count,
    goalsFor: Count,
    goalsAgainst: Count,
    points: z.number().int(),
  })
  .superRefine((r, ctx) => {
    if (r.played !== r.won + r.drawn + r.lost) ctx.addIssue({ code: 'custom', path: ['played'], message: 'played ≠ W + D + L' });
    if (r.points !== 3 * r.won + r.drawn) ctx.addIssue({ code: 'custom', path: ['points'], message: 'points ≠ 3W + D' });
  });
export type StandingRow = z.infer<typeof StandingRowSchema>;

export const Mood = z.enum(['furious', 'resigned', 'gallows', 'hopeful']);
export type Mood = z.infer<typeof Mood>;

export const FanReactionSchema = z.object({
  id: z.string().min(1),
  matchId: z.string().min(1),
  author: z.string().trim().min(1).max(40),
  mood: Mood,
  text: z.string().trim().min(1).max(140),
  postedAt: z.iso.datetime(),
});
export type FanReaction = z.infer<typeof FanReactionSchema>;

export const MatchListSchema = z.array(MatchSchema);
export const TableSchema = z
  .array(StandingRowSchema)
  .refine((rows) => new Set(rows.map((r) => r.club)).size === rows.length, 'Each club appears once');
export const FanReactionListSchema = z.array(FanReactionSchema);
