import type { ReactNode } from 'react';
import { EXERCISES, type ExerciseMeta } from '../data/exercises';
import { PageShell } from './PageShell';

interface ExerciseShellProps {
  meta: ExerciseMeta;
  children: ReactNode;
}

export function ExerciseShell({ meta, children }: ExerciseShellProps) {
  const index = EXERCISES.findIndex((e) => e.slug === meta.slug);
  const prev = EXERCISES[index - 1];
  const next = EXERCISES[index + 1];
  return (
    <PageShell
      kicker={`Exercise ${meta.code}${meta.sprint ? ` · ${meta.sprint}` : ''}`}
      title={meta.title}
      summary={meta.summary}
      pagerLabel="Exercise pagination"
      prev={prev ? { to: `/exercises/${prev.slug}`, label: `Ex ${prev.code}` } : undefined}
      next={next ? { to: `/exercises/${next.slug}`, label: `Ex ${next.code}` } : undefined}
    >
      {children}
    </PageShell>
  );
}
