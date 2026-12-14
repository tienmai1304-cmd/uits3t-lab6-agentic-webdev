import './hw3/hw3.css';

/**
 * HW 3 — Man Dan FC (a fictional club) losing-streak tracker.
 * Sections are filled by the following hw3 commits: tracker, standings, matchday feed, fan stories.
 */
export default function Hw3StreakTracker() {
  return (
    <div className="hw3">
      <section aria-labelledby="hw3-streak">
        <div className="section-head">
          <h2 id="hw3-streak">
            <span className="tag">Losing streak</span>
          </h2>
          <p>Consecutive league defeats for Man Dan FC, updated live on matchday.</p>
        </div>
      </section>
      <section aria-labelledby="hw3-table">
        <div className="section-head">
          <h2 id="hw3-table">
            <span className="tag">Relegation zone</span>
          </h2>
          <p>Bottom of the table and the gap to safety.</p>
        </div>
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
