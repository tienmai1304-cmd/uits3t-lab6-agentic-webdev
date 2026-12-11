import { Link } from 'react-router';
import { ChallengeBank } from '../features/career/ChallengeBank';
import { DIFFERENTIATORS, STATS } from '../features/career/data';
import { SelfAudit } from '../features/career/SelfAudit';
import { StatTile } from '../features/career/StatTile';
import '../features/career/career.css';

export default function Ex32CareerSkills() {
  return (
    <>
      <section aria-labelledby="ex32-market">
        <div className="section-head">
          <h2 id="ex32-market">
            <span className="tag">The market</span>
          </h2>
          <p>Basic CRUD and CSS clones are commoditized. Verification is the scarce skill.</p>
        </div>
        <div className="stats">
          {STATS.map((s, i) => (
            <StatTile key={s.value} stat={s} dark={i % 2 === 1} />
          ))}
        </div>
      </section>

      <section aria-labelledby="ex32-diff">
        <div className="section-head">
          <h2 id="ex32-diff">
            <span className="tag">6 differentiators</span>
          </h2>
          <p>Each one is demonstrated somewhere in this repo; follow the link to the evidence.</p>
        </div>
        <ol className="diff-grid plain-list">
          {DIFFERENTIATORS.map((d, i) => {
            const dark = i % 3 === 1;
            return (
              <li key={d.id} className={`card${dark ? ' card--dark' : ''}`}>
                <h3>
                  <span className={`tag${dark ? ' tag--light' : ''}`}>
                    {i + 1}. {d.title}
                  </span>
                </h3>
                <p>{d.detail}</p>
                <Link className="ex-link" to={d.evidence.to}>
                  <span className="ex-arrow" aria-hidden="true">
                    ↗
                  </span>
                  {d.evidence.label}
                </Link>
              </li>
            );
          })}
        </ol>
      </section>

      <section aria-labelledby="ex32-self">
        <div className="section-head">
          <h2 id="ex32-self">
            <span className="tag">Self-audit</span>
          </h2>
          <p>Be honest. Progress is saved in this browser only.</p>
        </div>
        <SelfAudit />
      </section>

      <section aria-labelledby="ex32-defense">
        <div className="section-head">
          <h2 id="ex32-defense">
            <span className="tag">Live defense prep</span>
          </h2>
          <p>The four AI-assisted interview challenges from the lab. Answer out loud before revealing.</p>
        </div>
        <ChallengeBank />
      </section>
    </>
  );
}
