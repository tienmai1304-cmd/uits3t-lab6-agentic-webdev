import type { ReactNode } from 'react';
import { Link } from 'react-router';

export interface PagerLink {
  to: string;
  label: string;
}

interface PageShellProps {
  /** Small mono line above the title, e.g. "Exercise 0.1 · Sprint 1". */
  kicker: string;
  title: string;
  summary: string;
  pagerLabel: string;
  prev?: PagerLink | undefined;
  next?: PagerLink | undefined;
  children: ReactNode;
}

/** Shared article frame for exercise and homework routes: heading block + prev/next pager. */
export function PageShell({ kicker, title, summary, pagerLabel, prev, next, children }: PageShellProps) {
  return (
    <article className="exercise">
      <header className="exercise-head">
        <p className="mono muted">{kicker}</p>
        <h1>
          <span className="tag">{title}</span>
        </h1>
        <p className="exercise-summary">{summary}</p>
      </header>
      {children}
      <nav className="exercise-pager" aria-label={pagerLabel}>
        {prev ? (
          <Link className="btn btn--ghost btn--small" to={prev.to}>
            ← {prev.label}
          </Link>
        ) : (
          <span />
        )}
        {next ? (
          <Link className="btn btn--small" to={next.to}>
            {next.label} →
          </Link>
        ) : null}
      </nav>
    </article>
  );
}
