import { Link } from 'react-router';
import { BONUSES, type BonusMeta } from '../data/bonus';
import { EXERCISES } from '../data/exercises';
import { HOMEWORK } from '../data/homework';
import { HeroArt } from '../components/HeroArt';
import './home.css';

const STACK = ['React 19', 'TypeScript', 'Zod v4', 'Express 5', 'MCP v2', 'Playwright'] as const;

/** Alternate light/dark like a checkerboard: L D / D L / L D ... */
const isDark = (i: number) => (Math.floor(i / 2) % 2 === 0 ? i % 2 === 1 : i % 2 === 0);

interface RouteCardProps {
  index: number;
  heading: string;
  summary: string;
  to: string;
  linkLabel: string;
  linkText: string;
}

function RouteCard({ index, heading, summary, to, linkLabel, linkText }: RouteCardProps) {
  const dark = isDark(index);
  return (
    <li className={`ex-card${dark ? ' ex-card--dark' : ''}`}>
      <h3>
        <span className={`tag${dark ? ' tag--light' : ''}`}>{heading}</span>
      </h3>
      <p>{summary}</p>
      <Link className="ex-link" to={to} aria-label={linkLabel}>
        <span className="ex-arrow" aria-hidden="true">
          ↗
        </span>
        {linkText}
      </Link>
    </li>
  );
}

/** `bonuses` is injectable for tests; the section is left out while no bonus has a page. */
export function HomePage({ bonuses = BONUSES }: { bonuses?: readonly BonusMeta[] }) {
  return (
    <>
      <section className="hero" aria-labelledby="hero-title">
        <div className="hero-copy">
          <h1 id="hero-title">Building verified web apps with AI agents</h1>
          <p>
            Lab 6 of UIT S3T: media social architecture, custom MCP servers for web developers and 2026 career
            readiness. Every exercise lives on its own route below.
          </p>
          <Link className="btn" to="/exercises/0-1">
            Start Exercise 0.1
          </Link>
        </div>
        <HeroArt />
      </section>

      <ul className="stack-strip" aria-label="Technology stack">
        {STACK.map((name) => (
          <li key={name}>{name}</li>
        ))}
      </ul>

      <section aria-labelledby="ex-title">
        <div className="section-head">
          <h2 id="ex-title">
            <span className="tag">Exercises</span>
          </h2>
          <p>Eight in-class exercises across three sprints. Each one is a separate route with its own commits.</p>
        </div>
        <ul className="ex-grid">
          {EXERCISES.map((ex, i) => (
            <RouteCard
              key={ex.slug}
              index={i}
              heading={`Ex ${ex.code} · ${ex.title}`}
              summary={ex.summary}
              to={`/exercises/${ex.slug}`}
              linkLabel={`Open exercise ${ex.code}`}
              linkText="Open exercise"
            />
          ))}
        </ul>
      </section>

      <section className="cta" aria-labelledby="cta-title">
        <div>
          <h2 id="cta-title">Let’s verify things</h2>
          <p>AI writes the first draft. You own the architecture, security and verification.</p>
          <Link className="btn" to="/exercises/3-1">
            See the CI gates
          </Link>
        </div>
        <svg viewBox="0 0 120 120" width="140" aria-hidden="true">
          <circle cx="60" cy="60" r="34" className="art-ink" />
          <circle cx="50" cy="56" r="5" className="art-surface" />
          <circle cx="70" cy="56" r="5" className="art-surface" />
          <path d="M100 92l5 14 14 5-14 5-5 14-5-14-14-5 14-5z" className="art-accent" transform="translate(-20 -20)" />
        </svg>
      </section>

      <section aria-labelledby="hw-title">
        <div className="section-head">
          <h2 id="hw-title">
            <span className="tag">Homework</span>
          </h2>
          <p>Three take-home capstones, each on its own route and built on top of the exercise modules.</p>
        </div>
        <ul className="ex-grid">
          {HOMEWORK.map((hw, i) => (
            <RouteCard
              key={hw.slug}
              index={i}
              heading={`${hw.code} · ${hw.title}`}
              summary={`${hw.summary} (${hw.weight})`}
              to={`/homework/${hw.slug}`}
              linkLabel={`Open homework ${hw.slug}`}
              linkText="Open homework"
            />
          ))}
        </ul>
      </section>

      {bonuses.length > 0 ? (
        <section aria-labelledby="bonus-title">
          <div className="section-head">
            <h2 id="bonus-title">
              <span className="tag">Bonus</span>
            </h2>
            <p>Optional extensions on top of the homework, each on its own route.</p>
          </div>
          <ul className="ex-grid">
            {bonuses.map((b, i) => (
              <RouteCard
                key={b.slug}
                index={i}
                heading={`${b.code} · ${b.title}`}
                summary={b.summary}
                to={`/bonus/${b.slug}`}
                linkLabel={`Open ${b.code}`}
                linkText="Open bonus"
              />
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="pulse-home-title">
        <div className="section-head">
          <h2 id="pulse-home-title">
            <span className="tag">Mini project</span>
          </h2>
          <p>S3T Pulse: evidence dossiers, handcam reels and the Man Dan FC tracker in one app.</p>
        </div>
        <Link className="btn" to="/pulse">
          Open S3T Pulse
        </Link>
      </section>
    </>
  );
}
