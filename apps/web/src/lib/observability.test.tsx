import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import type { Metric } from 'web-vitals';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppErrorBoundary } from '../components/AppErrorBoundary';
import { initObservability, resetObservabilityForTests, type ObservabilityDeps } from './observability';

type Cb = (m: Metric) => void;

function mockDeps() {
  const vitals: Record<'LCP' | 'INP' | 'CLS', Cb[]> = { LCP: [], INP: [], CLS: [] };
  const deps = {
    init: vi.fn(),
    browserTracingIntegration: vi.fn(() => ({ name: 'BrowserTracing' })),
    setMeasurement: vi.fn(),
    onLCP: vi.fn((cb: Cb) => void vitals.LCP.push(cb)),
    onINP: vi.fn((cb: Cb) => void vitals.INP.push(cb)),
    onCLS: vi.fn((cb: Cb) => void vitals.CLS.push(cb)),
  };
  const fire = (name: 'LCP' | 'INP' | 'CLS', value: number) => vitals[name].forEach((cb) => cb({ name, value } as Metric));
  return { deps, asDeps: deps as unknown as ObservabilityDeps, fire };
}

beforeEach(() => resetObservabilityForTests());

describe('initObservability', () => {
  it('is a complete no-op without a DSN (no init, no vitals listeners)', () => {
    const { deps, asDeps } = mockDeps();
    expect(initObservability({ dsn: undefined }, asDeps)).toBe(false);
    expect(initObservability({ dsn: '' }, asDeps)).toBe(false);
    for (const fn of Object.values(deps)) expect(fn).not.toHaveBeenCalled();
  });

  it('with a DSN: inits Sentry with browserTracingIntegration and maps LCP/INP/CLS to setMeasurement', () => {
    const { deps, asDeps, fire } = mockDeps();
    const dsn = 'https://public@o0.ingest.example.invalid/1';
    expect(initObservability({ dsn, tracesSampleRate: 0.5, environment: 'test' }, asDeps)).toBe(true);

    expect(deps.browserTracingIntegration).toHaveBeenCalledTimes(1);
    expect(deps.init).toHaveBeenCalledWith({
      dsn,
      environment: 'test',
      integrations: [{ name: 'BrowserTracing' }],
      tracesSampleRate: 0.5,
    });

    fire('LCP', 1234.5);
    fire('INP', 88);
    fire('CLS', 0.04);
    expect(deps.setMeasurement.mock.calls).toEqual([
      ['lcp', 1234.5, 'millisecond'],
      ['inp', 88, 'millisecond'],
      ['cls', 0.04, 'none'],
    ]);
  });

  it('initialises only once', () => {
    const { deps, asDeps } = mockDeps();
    initObservability({ dsn: 'https://public@o0.ingest.example.invalid/1' }, asDeps);
    initObservability({ dsn: 'https://public@o0.ingest.example.invalid/1' }, asDeps);
    expect(deps.init).toHaveBeenCalledTimes(1);
    expect(deps.onLCP).toHaveBeenCalledTimes(1);
  });

  it('defaults to production and a 0.2 trace sample rate', () => {
    const { deps, asDeps } = mockDeps();
    initObservability({ dsn: 'https://public@o0.ingest.example.invalid/1' }, asDeps);
    expect(deps.init).toHaveBeenCalledWith(expect.objectContaining({ environment: 'production', tracesSampleRate: 0.2 }));
  });
});

describe('AppErrorBoundary', () => {
  afterEach(() => vi.restoreAllMocks());

  it('renders an accessible alert with a working "Try again" button', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let crash = true;
    function Boom() {
      if (crash) throw new Error('boom');
      return <p>Recovered</p>;
    }
    function Harness() {
      const [, force] = useState(0);
      return (
        <AppErrorBoundary>
          <button type="button" onClick={() => force((n) => n + 1)}>
            rerender
          </button>
          <Boom />
        </AppErrorBoundary>
      );
    }
    render(<Harness />);
    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong');
    crash = false;
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByText('Recovered')).toBeInTheDocument();
  });
});
