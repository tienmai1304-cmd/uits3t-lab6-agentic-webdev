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

export function App() {
  return (
    <BrowserRouter>
      <Routes>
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
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
