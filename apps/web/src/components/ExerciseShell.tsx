import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { EXERCISES, type ExerciseMeta } from '../data/exercises';

interface ExerciseShellProps {
  meta: ExerciseMeta;
  children: ReactNode;
}

export function ExerciseShell({ meta, children }: ExerciseShellProps) {
  const index = EXERCISES.findIndex((e) => e.slug === meta.slug);
  const prev = EXERCISES[index - 1];
  const next = EXERCISES[index + 1];
  return (
    <article className="exercise">
      <header className="exercise-head">
        <p className="mono muted">
          Exercise {meta.code}
          {meta.sprint ? ` · ${meta.sprint}` : ''}
        </p>
        <h1>
          <span className="tag">{meta.title}</span>
        </h1>
        <p className="exercise-summary">{meta.summary}</p>
      </header>
      {children}
      <nav className="exercise-pager" aria-label="Exercise pagination">
        {prev ? (
          <Link className="btn btn--ghost btn--small" to={`/exercises/${prev.slug}`}>
            ← Ex {prev.code}
          </Link>
        ) : (
          <span />
        )}
        {next ? (
          <Link className="btn btn--small" to={`/exercises/${next.slug}`}>
            Ex {next.code} →
          </Link>
        ) : null}
      </nav>
    </article>
  );
}
