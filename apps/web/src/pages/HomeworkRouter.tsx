import { lazy, Suspense, type ComponentType, type LazyExoticComponent } from 'react';
import { useParams } from 'react-router';
import { PageShell } from '../components/PageShell';
import { findHomework, HOMEWORK } from '../data/homework';
import { NotFoundPage } from './NotFoundPage';

/** Each homework is code-split into its own chunk (same pattern as ExerciseRouter). */
const PAGES: Record<string, LazyExoticComponent<ComponentType>> = {
  '1': lazy(() => import('../homework/Hw1MediaPlatform')),
  '2': lazy(() => import('../homework/Hw2McpQaAgent')),
  '3': lazy(() => import('../homework/Hw3StreakTracker')),
};

export default function HomeworkRouter() {
  const { slug } = useParams();
  const meta = findHomework(slug);
  if (!meta) return <NotFoundPage />;
  const index = HOMEWORK.findIndex((h) => h.slug === meta.slug);
  const prev = HOMEWORK[index - 1];
  const next = HOMEWORK[index + 1];
  const Page = PAGES[meta.slug];
  return (
    <PageShell
      kicker={`Homework ${meta.slug} · ${meta.weight} of the grade`}
      title={meta.title}
      summary={meta.summary}
      pagerLabel="Homework pagination"
      prev={prev ? { to: `/homework/${prev.slug}`, label: prev.code } : undefined}
      next={next ? { to: `/homework/${next.slug}`, label: next.code } : undefined}
    >
      {Page ? (
        <Suspense fallback={<p className="mono">Loading…</p>}>
          <Page />
        </Suspense>
      ) : (
        <p className="muted">Implementation in progress.</p>
      )}
    </PageShell>
  );
}
