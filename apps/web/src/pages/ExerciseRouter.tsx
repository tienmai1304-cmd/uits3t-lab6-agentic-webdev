import { useParams } from 'react-router';
import { findExercise } from '../data/exercises';
import { ExerciseShell } from '../components/ExerciseShell';
import { NotFoundPage } from './NotFoundPage';

/** Maps /exercises/:slug to the matching exercise page. */
export default function ExerciseRouter() {
  const { slug } = useParams();
  const meta = findExercise(slug);
  if (!meta) return <NotFoundPage />;
  return (
    <ExerciseShell meta={meta}>
      <p className="muted">Implementation in progress.</p>
    </ExerciseShell>
  );
}
