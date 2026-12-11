import { lazy, Suspense, type ComponentType, type LazyExoticComponent } from 'react';
import { useParams } from 'react-router';
import { findExercise } from '../data/exercises';
import { ExerciseShell } from '../components/ExerciseShell';
import { NotFoundPage } from './NotFoundPage';

/** Each exercise is code-split into its own chunk. */
const PAGES: Record<string, LazyExoticComponent<ComponentType>> = {
  '0-1': lazy(() => import('../exercises/Ex01AuthHygiene')),
  '0-2': lazy(() => import('../exercises/Ex02FeedHygiene')),
  '1-1': lazy(() => import('../exercises/Ex11PresignedStorage')),
  '1-2': lazy(() => import('../exercises/Ex12SigningApi')),
  '2-1': lazy(() => import('../exercises/Ex21McpServer')),
  '2-2': lazy(() => import('../exercises/Ex22AgentLoop')),
  '3-1': lazy(() => import('../exercises/Ex31AgentsCi')),
  '3-2': lazy(() => import('../exercises/Ex32CareerSkills')),
};

export default function ExerciseRouter() {
  const { slug } = useParams();
  const meta = findExercise(slug);
  if (!meta) return <NotFoundPage />;
  const Page = PAGES[meta.slug];
  return (
    <ExerciseShell meta={meta}>
      {Page ? (
        <Suspense fallback={<p className="mono">Loading…</p>}>
          <Page />
        </Suspense>
      ) : (
        <p className="muted">Implementation in progress.</p>
      )}
    </ExerciseShell>
  );
}
