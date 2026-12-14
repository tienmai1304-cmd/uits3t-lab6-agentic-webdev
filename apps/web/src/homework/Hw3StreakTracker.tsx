import { computeStreak } from '../features/streak/computeStreak';
import { relegationDelta, tableBefore } from '../features/streak/relegation';
import { RelegationSummary } from '../features/streak/RelegationSummary';
import { CLUB, RELEGATION_SPOTS, SEED_MATCHES, SEED_TABLE } from '../features/streak/seed';
import { StandingsTable } from '../features/streak/StandingsTable';
import { StreakCounter } from '../features/streak/StreakCounter';
import './hw3/hw3.css';

/** HW 3 — Man Dan FC (a fictional club) losing-streak tracker. */
export default function Hw3StreakTracker() {
  const matches = SEED_MATCHES;
  const table = SEED_TABLE;
  const matchday = Math.max(0, ...matches.filter((m) => m.status === 'played').map((m) => m.matchday));
  const previous = tableBefore(table, matches, matchday);
  const streak = computeStreak(matches, CLUB);
  const delta = relegationDelta(table, CLUB, { previous, relegationSpots: RELEGATION_SPOTS });
  const next = matches.find((m) => m.status === 'scheduled' && (m.home === CLUB || m.away === CLUB));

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
            {next ? (
              <p className="mono hw3-next">
                Next: matchday {next.matchday}, {next.home} v {next.away}
              </p>
            ) : null}
          </div>
        </div>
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
          <p>Post-match stories from the away end.</p>
        </div>
      </section>
    </div>
  );
}
