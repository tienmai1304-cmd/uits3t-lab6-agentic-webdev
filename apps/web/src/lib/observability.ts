import * as Sentry from '@sentry/react';
import { onCLS, onINP, onLCP, type Metric } from 'web-vitals';
import { env } from './env';

type MeasurementUnit = 'millisecond' | 'none';

/** The Sentry and web-vitals surface we use, injectable for tests. */
export interface ObservabilityDeps {
  init: typeof Sentry.init;
  browserTracingIntegration: typeof Sentry.browserTracingIntegration;
  setMeasurement: typeof Sentry.setMeasurement;
  onLCP: (cb: (m: Metric) => void) => void;
  onINP: (cb: (m: Metric) => void) => void;
  onCLS: (cb: (m: Metric) => void) => void;
}

const defaultDeps: ObservabilityDeps = {
  init: Sentry.init,
  browserTracingIntegration: Sentry.browserTracingIntegration,
  setMeasurement: Sentry.setMeasurement,
  onLCP,
  onINP,
  onCLS,
};

export interface ObservabilityConfig {
  dsn?: string | undefined;
  tracesSampleRate?: number | undefined;
  environment?: string;
}

/** Core Web Vitals → Sentry measurements (LCP/INP in ms, CLS unitless). */
export const VITALS: readonly { metric: 'LCP' | 'INP' | 'CLS'; name: string; unit: MeasurementUnit }[] = [
  { metric: 'LCP', name: 'lcp', unit: 'millisecond' },
  { metric: 'INP', name: 'inp', unit: 'millisecond' },
  { metric: 'CLS', name: 'cls', unit: 'none' },
];

let started = false;

/**
 * Starts Sentry (browser tracing) and Core Web Vitals reporting.
 * Without a DSN it does nothing at all: no SDK init, no listeners, no network.
 * Returns whether observability is active. Safe to call more than once.
 */
export function initObservability(
  config: ObservabilityConfig = {
    dsn: env.VITE_SENTRY_DSN,
    tracesSampleRate: env.VITE_SENTRY_TRACES_SAMPLE_RATE,
    environment: import.meta.env.MODE,
  },
  deps: ObservabilityDeps = defaultDeps,
): boolean {
  if (!config.dsn) return false;
  if (started) return true;
  started = true;
  deps.init({
    dsn: config.dsn,
    environment: config.environment ?? 'production',
    integrations: [deps.browserTracingIntegration()],
    tracesSampleRate: config.tracesSampleRate ?? 0.2,
  });
  const report = (unit: MeasurementUnit, name: string) => (m: Metric) => deps.setMeasurement(name, m.value, unit);
  for (const v of VITALS) {
    const subscribe = v.metric === 'LCP' ? deps.onLCP : v.metric === 'INP' ? deps.onINP : deps.onCLS;
    subscribe(report(v.unit, v.name));
  }
  return true;
}

/**
 * Marks everything Sentry sends from now on with the area and route pattern (never a raw
 * URL with ids). Returns the cleanup that removes the marks. Does nothing without a DSN.
 */
export function tagRoute(area: string, route: string, setTag: typeof Sentry.setTag = Sentry.setTag): () => void {
  setTag('app.area', area);
  setTag('route', route);
  return () => {
    setTag('app.area', undefined);
    setTag('route', undefined);
  };
}

/** Test hook: allow a fresh init in the next test. */
export function resetObservabilityForTests() {
  started = false;
}
