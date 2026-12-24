import { describe, expect, it } from 'vitest';
import { fanStories, reactionFor, toStory } from './fanStories';
import { FanReactionSchema } from './schemas';
import { CLUB, SEED_MATCHES, SEED_REACTIONS } from './seed';
import { initLeague } from './leagueReducer';
import { nextFixture, playFixture } from './simulate';

describe('fan reaction stories', () => {
  it('maps reactions to StoriesStrip stories with the mood in words, newest first', () => {
    expect(toStory(SEED_REACTIONS[0]!)).toEqual({
      _id: 'r1',
      player: 'northstand_ultra',
      headline: 'Furious: Five in a row. The coach has run out of formations.',
      createdAt: '2026-12-12T10:05:00.000Z',
    });
    expect(fanStories(SEED_REACTIONS).map((s) => s._id)).toEqual(['r5', 'r4', 'r3', 'r2', 'r1']);
  });

  it('builds a valid post-match reaction for each outcome and none for unplayed matches', () => {
    const fixture = nextFixture(initLeague(SEED_MATCHES, []), CLUB);
    expect(reactionFor(fixture, CLUB)).toBeNull();
    for (const o of ['W', 'D', 'L'] as const) {
      const r = reactionFor(playFixture(fixture, CLUB, o), CLUB);
      expect(FanReactionSchema.safeParse(r).success).toBe(true);
      expect(r?.mood).toBe({ W: 'hopeful', D: 'resigned', L: 'furious' }[o]);
    }
  });
});
