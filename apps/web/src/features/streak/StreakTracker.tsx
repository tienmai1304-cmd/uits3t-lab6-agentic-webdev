import { realtimeMode } from '../realtime';
import { demoBus } from '../realtime/demoRealtime';
import { StoriesStrip } from '../feed/StoriesStrip';
import { computeStreak } from './computeStreak';
import { fanStories, reactionFor } from './fanStories';
import { MatchdayControls } from './MatchdayControls';
import { relegationDelta } from './relegation';
import { RelegationSummary } from './RelegationSummary';
import type { Match } from './schemas';
import { CLUB, RELEGATION_SPOTS } from './seed';
import { StandingsTable } from './StandingsTable';
import { StreakCounter } from './StreakCounter';
import { MATCHDAY_CHANNEL, REACTION_EVENT, RESULT_EVENT, type League } from './useMatchday';
import '../feed/feed.css';
import './tracker.css';

/** Man Dan FC (a fictional club) losing-streak tracker, shared by /homework/3 and /pulse/tracker. */
export function StreakTracker({ state, rejected }: League) {
  const { matches, table, previous, matchday, latest, reactions } = state;
  const streak = computeStreak(matches, CLUB);
  const delta = relegationDelta(table, CLUB, { previous, relegationSpots: RELEGATION_SPOTS });
  /** Demo mode: behave like the server: broadcast the result, then a post-match fan reaction. */
  const publish = (m: Match) => {
    demoBus.emit(MATCHDAY_CHANNEL, RESULT_EVENT, m);
    const reaction = reactionFor(m, CLUB);
    if (reaction) demoBus.emit(MATCHDAY_CHANNEL, REACTION_EVENT, reaction);
  };

  return (
    <div className="hw3">
      <section aria-labelledby="hw3-streak">
        <div className="section-head">
          <h2 id="hw3-streak">
            <span className="tag">Losing streak</span>
          </h2>
          <p>Consecutive league defeats for {CLUB}. Draws break the run; postponed matches are ignored.</p>
        </div>
        <div className="hw3-top">
          <StreakCounter club={CLUB} streak={streak} />
          <div className="card hw3-side">
            <h3>Relegation watch</h3>
            <RelegationSummary delta={delta} sinceMatchday={matchday - 1} />
            {realtimeMode === 'demo' ? (
              <MatchdayControls state={state} club={CLUB} publish={publish} />
            ) : (
              <p className="mono hw3-next">Live: results arrive on the Pusher “{MATCHDAY_CHANNEL}” channel.</p>
            )}
          </div>
        </div>
        <p role="status" className="mono hw3-latest">
          {latest
            ? `Matchday ${latest.matchday} result: ${latest.home} ${latest.homeGoals}–${latest.awayGoals} ${latest.away}.`
            : ''}
          {rejected > 0 ? ` ${rejected} invalid realtime message(s) ignored.` : ''}
        </p>
      </section>

      <section aria-labelledby="hw3-table">
        <div className="section-head">
          <h2 id="hw3-table">
            <span className="tag">Relegation zone</span>
          </h2>
          <p>Full table; arrows compare with the previous matchday.</p>
        </div>
        <StandingsTable table={table} previous={previous} club={CLUB} matchday={matchday} relegationSpots={RELEGATION_SPOTS} />
      </section>

      <section aria-labelledby="hw3-fans">
        <div className="section-head">
          <h2 id="hw3-fans">
            <span className="tag">Fan reactions</span>
          </h2>
          <p>Post-match stories from the away end; new ones arrive after each result.</p>
        </div>
        <StoriesStrip stories={fanStories(reactions)} label="Fan reactions" />
      </section>
    </div>
  );
}
