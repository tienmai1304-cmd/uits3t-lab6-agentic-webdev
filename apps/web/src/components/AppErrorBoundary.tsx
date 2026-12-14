import { ErrorBoundary } from '@sentry/react';
import type { ReactNode } from 'react';

/**
 * Sentry.ErrorBoundary reports render errors when Sentry is initialised and is a
 * plain error boundary otherwise. The fallback is an alert with a real button.
 */
export function AppErrorBoundary({ children }: { children: ReactNode }) {
  return (
    <ErrorBoundary
      fallback={({ resetError }) => (
        <main className="page">
          <div role="alert" className="card">
            <h1>Something went wrong</h1>
            <p>The error was reported. Try again, or reload the page.</p>
            <button type="button" className="btn" onClick={resetError}>
              Try again
            </button>
          </div>
        </main>
      )}
    >
      {children}
    </ErrorBoundary>
  );
}
