import type { Story } from '../../types/post';
import { outcomeFor } from './computeStreak';
import type { FanReaction, Match, Mood } from './schemas';

const MOOD_LABEL: Record<Mood, string> = { furious: 'Furious', resigned: 'Resigned', gallows: 'Gallows humour', hopeful: 'Hopeful' };

/** Adapter: a fan reaction becomes a story chip for the shared StoriesStrip (mood in words, not emoji). */
export function toStory(r: FanReaction): Story {
  return { _id: r.id, player: r.author, headline: `${MOOD_LABEL[r.mood]}: ${r.text}`, createdAt: r.postedAt };
}

/** Newest first. */
export function fanStories(reactions: readonly FanReaction[]): Story[] {
  return [...reactions].sort((a, b) => b.postedAt.localeCompare(a.postedAt)).map(toStory);
}

const LINES: Record<'W' | 'D' | 'L', { mood: Mood; text: (score: string) => string }> = {
  L: { mood: 'furious', text: (s) => `${s}. Another one. Somebody check if the ball is round.` },
  D: { mood: 'resigned', text: (s) => `${s}. A point. The streak is over, the misery is not.` },
  W: { mood: 'hopeful', text: (s) => `${s}! Told you. Great escape starts here.` },
};

/** The post-match reaction the demo "server" publishes after a simulated result. */
export function reactionFor(m: Match, club: string): FanReaction | null {
  const o = outcomeFor(m, club);
  if (!o) return null;
  const score = `${m.home} ${m.homeGoals}–${m.awayGoals} ${m.away}`;
  const line = LINES[o];
  return {
    id: `${m.id}-fan`,
    matchId: m.id,
    author: 'away_end_live',
    mood: line.mood,
    text: line.text(score).slice(0, 140),
    postedAt: new Date(Date.parse(m.kickoff) + 2 * 60 * 60 * 1000).toISOString(),
  };
}
