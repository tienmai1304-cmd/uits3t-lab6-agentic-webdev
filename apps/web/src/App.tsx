import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router';
import { Layout } from './components/Layout';
import { HomePage } from './pages/HomePage';
import { NotFoundPage } from './pages/NotFoundPage';
import './styles/fonts';
import './styles/global.css';
import './styles/ui.css';
import './components/layout.css';

const ExerciseRouter = lazy(() => import('./pages/ExerciseRouter'));
const HomeworkRouter = lazy(() => import('./pages/HomeworkRouter'));
const BonusRouter = lazy(() => import('./pages/BonusRouter'));
const PulseRouter = lazy(() => import('./pulse/PulseRouter'));

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Mini project: has its own shell (landmarks, theme, navigation). */}
        <Route
          path="pulse/*"
          element={
            <Suspense fallback={<p className="mono">Loading S3T Pulse…</p>}>
              <PulseRouter />
            </Suspense>
          }
        />
        <Route element={<Layout />}>
          <Route index element={<HomePage />} />
          <Route
            path="exercises/:slug"
            element={
              <Suspense fallback={<p className="mono">Loading exercise…</p>}>
                <ExerciseRouter />
              </Suspense>
            }
          />
          <Route
            path="homework/:slug/*"
            element={
              <Suspense fallback={<p className="mono">Loading homework…</p>}>
                <HomeworkRouter />
              </Suspense>
            }
          />
          <Route
            path="bonus/:slug"
            element={
              <Suspense fallback={<p className="mono">Loading bonus…</p>}>
                <BonusRouter />
              </Suspense>
            }
          />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
