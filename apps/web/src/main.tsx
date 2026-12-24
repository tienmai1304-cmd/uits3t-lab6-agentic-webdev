import './lib/zodSetup';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { AppErrorBoundary } from './components/AppErrorBoundary';
import { initObservability } from './lib/observability';
import { initTheme } from './lib/theme';

// Sentry + Core Web Vitals; a no-op unless VITE_SENTRY_DSN is set.
initObservability();

// Before the first render, so no page flashes in the wrong theme.
initTheme();

// React 19 root: ReactDOM.render was removed, createRoot is the only mount API.
const container = document.getElementById('root');
if (!container) throw new Error('Root container #root missing');

createRoot(container).render(
  <StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </StrictMode>,
);
