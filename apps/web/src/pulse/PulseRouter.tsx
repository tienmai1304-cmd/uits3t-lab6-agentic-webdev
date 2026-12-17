import { lazy, Suspense } from 'react';
import { Outlet, Route, Routes } from 'react-router';
import { PulseLayout } from './components/PulseLayout';
import { DossierListPage } from './pages/DossierListPage';
import { DossierPage } from './pages/DossierPage';
import { PulseHome } from './pages/PulseHome';
import { PulseNotFound } from './pages/PulseNotFound';
import { PulseProvider } from './state/PulseProvider';
import './styles/theme.css';
import './styles/pulse.css';

const ReelsPage = lazy(() => import('./pages/ReelsPage'));
const TrackerPage = lazy(() => import('./pages/TrackerPage'));

/** Keeps the shell mounted while a lazy page loads. */
function LazyOutlet() {
  return (
    <Suspense fallback={<p className="mono">Loading…</p>}>
      <Outlet />
    </Suspense>
  );
}

export default function PulseRouter() {
  return (
    <PulseProvider>
      <Routes>
        <Route element={<PulseLayout />}>
          <Route index element={<PulseHome />} />
          <Route path="dossiers" element={<DossierListPage />} />
          <Route path="dossier/:id" element={<DossierPage />} />
          <Route element={<LazyOutlet />}>
            <Route path="reels" element={<ReelsPage />} />
            <Route path="tracker" element={<TrackerPage />} />
          </Route>
          <Route path="*" element={<PulseNotFound />} />
        </Route>
      </Routes>
    </PulseProvider>
  );
}
