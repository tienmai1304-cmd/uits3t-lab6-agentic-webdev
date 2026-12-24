import { ErrorBoundary } from '@sentry/react';
import { useEffect, useRef, type ReactNode } from 'react';
import { useLocation } from 'react-router';
import { routePattern } from '../routePattern';

/** A lazy page whose file is gone, usually because a new version was deployed in the meantime. */
const isMissingChunk = (error: unknown) =>
  error instanceof Error && /dynamically imported module|importing a module script failed|unable to preload/i.test(error.message);

function Crash({ error, resetError }: { error: unknown; resetError: () => void }) {
  const { pathname } = useLocation();
  const crashedAt = useRef(pathname);
  const missing = isMissingChunk(error);

  // Navigation stays usable, so leaving the broken page must also leave the error behind.
  useEffect(() => {
    if (crashedAt.current !== pathname) resetError();
  }, [pathname, resetError]);

  return (
    <div role="alert" className="card">
      <h1>{missing ? 'This page has a newer version' : 'This page stopped working'}</h1>
      <p>{missing ? 'Reload to get the current version.' : 'Try again, or pick another page above.'}</p>
      <p>
        <button type="button" className="btn" onClick={missing ? () => window.location.reload() : resetError}>
          {missing ? 'Reload page' : 'Try again'}
        </button>
      </p>
    </div>
  );
}

/** Keeps the Pulse header and navigation alive when one page throws, and tells Sentry which page it was. */
export function PulseErrorBoundary({ children }: { children: ReactNode }) {
  return (
    <ErrorBoundary
      beforeCapture={(scope) => {
        scope.setTag('app.area', 'pulse');
        scope.setTag('route', routePattern(window.location.pathname));
      }}
      fallback={({ error, resetError }) => <Crash error={error} resetError={resetError} />}
    >
      {children}
    </ErrorBoundary>
  );
}
