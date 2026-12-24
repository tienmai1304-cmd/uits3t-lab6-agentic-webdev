import type { Outcome } from './computeStreak';
import type { LeagueState } from './leagueReducer';
import { nextFixture, playFixture } from './simulate';
import type { Match } from './schemas';

interface Props {
  state: LeagueState;
  club: string;
  /** Broadcasts the result on the realtime channel (demo bus in demo mode). */
  publish: (match: Match) => void;
}

const BUTTONS: { outcome: Outcome; label: string }[] = [
  { outcome: 'L', label: 'Simulate a loss' },
  { outcome: 'D', label: 'Simulate a draw' },
  { outcome: 'W', label: 'Simulate a win' },
];

/** Matchday simulator: emits a result like a server would; the page only reacts to the channel. */
export function MatchdayControls({ state, club, publish }: Props) {
  const fixture = nextFixture(state, club);
  return (
    <div className="matchday-controls">
      <p className="mono">
        Next fixture · matchday {fixture.matchday}: {fixture.home} v {fixture.away}
      </p>
      <div className="mcp-actions">
        {BUTTONS.map((b) => (
          <button
            key={b.outcome}
            type="button"
            className={`btn btn--small${b.outcome === 'L' ? '' : ' btn--ghost'}`}
            onClick={() => publish(playFixture(fixture, club, b.outcome))}
          >
            {b.label}
          </button>
        ))}
      </div>
    </div>
  );
}
