import { Link } from 'react-router';
import { EXERCISES } from '../data/exercises';
import { HeroArt } from '../components/HeroArt';
import './home.css';

const STACK = ['React 19', 'TypeScript', 'Zod v4', 'Express 5', 'MCP v2', 'Playwright'] as const;

const HOMEWORKS = [
  { code: 'HW 1', text: 'Full-stack #JusticeForHimassTanVuu media social platform with signed direct uploads.' },
  { code: 'HW 2', text: 'Custom web-dev MCP server with three typed tools and a self-healing QA agent.' },
  { code: 'HW 3', text: 'Man Dan FC streak tracker with GitHub Actions CI, Sentry RUM and portfolio delivery.' },
] as const;

export function HomePage() {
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
          {EXERCISES.map((ex, i) => {
            // Alternate light/dark like a checkerboard: L D / D L / L D ...
            const dark = Math.floor(i / 2) % 2 === 0 ? i % 2 === 1 : i % 2 === 0;
            return (
              <li key={ex.slug} className={`ex-card${dark ? ' ex-card--dark' : ''}`}>
                <h3>
                  <span className={`tag${dark ? ' tag--light' : ''}`}>
                    Ex {ex.code} · {ex.title}
                  </span>
                </h3>
                <p>{ex.summary}</p>
                <Link className="ex-link" to={`/exercises/${ex.slug}`} aria-label={`Open exercise ${ex.code}`}>
                  <span className="ex-arrow" aria-hidden="true">
                    ↗
                  </span>
                  Open exercise
                </Link>
              </li>
            );
          })}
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
          <circle cx="60" cy="60" r="34" fill="#191a23" />
          <circle cx="50" cy="56" r="5" fill="#fff" />
          <circle cx="70" cy="56" r="5" fill="#fff" />
          <path d="M100 92l5 14 14 5-14 5-5 14-5-14-14-5 14-5z" fill="#b9ff66" transform="translate(-20 -20)" />
        </svg>
      </section>

      <section aria-labelledby="hw-title">
        <div className="section-head">
          <h2 id="hw-title">
            <span className="tag">Homework</span>
          </h2>
          <p>Take-home capstones, built after the exercises on the same repo.</p>
        </div>
        <ul className="hw-bar">
          {HOMEWORKS.map((hw) => (
            <li key={hw.code}>
              <p className="mono hw-code">{hw.code}</p>
              <p>{hw.text}</p>
              <p className="hw-soon mono">Coming soon</p>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
