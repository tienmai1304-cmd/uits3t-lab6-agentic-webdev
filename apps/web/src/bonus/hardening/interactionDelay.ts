/** The parts of a PerformanceEventTiming entry that are used here. */
export interface TimedEvent {
  startTime: number;
  duration: number;
  interactionId: number;
  target: Node | null;
}

export interface RunWindow {
  start: number;
  /** Infinity while the run is going. */
  end: number;
}

export interface Delay {
  /** Slow enough to be reported: the browser leaves out events below MIN_EVENT_MS. */
  interactions: number;
  worstMs: number;
}

/** The lowest threshold the Event Timing API accepts. */
export const MIN_EVENT_MS = 16;

/**
 * The interaction delay of one run, measured like INP: from the click or key press to the next
 * paint. One interaction is several events (pointerdown, pointerup, click) with one id; the
 * longest counts. Only events on the test controls count, so the click on "Run" does not.
 */
export function delayDuring(run: RunWindow, events: readonly TimedEvent[], controls: Node | null): Delay {
  const longest = new Map<number, number>();
  for (const e of events) {
    if (!e.interactionId || !e.target || !controls?.contains(e.target)) continue;
    if (e.startTime < run.start || e.startTime > run.end) continue;
    longest.set(e.interactionId, Math.max(longest.get(e.interactionId) ?? 0, e.duration));
  }
  return { interactions: longest.size, worstMs: Math.max(0, ...longest.values()) };
}

export const eventTimingSupported = (): boolean =>
  typeof PerformanceObserver !== 'undefined' && (PerformanceObserver.supportedEntryTypes ?? []).includes('event');

/** Reports interaction events as the browser delivers them, shortly after the paint. Returns the cleanup. */
export function observeInteractions(onEvents: (events: TimedEvent[]) => void): () => void {
  if (!eventTimingSupported()) return () => {};
  const observer = new PerformanceObserver((list) => onEvents(list.getEntries() as unknown as TimedEvent[]));
  // `durationThreshold` is in the Event Timing standard but not in the DOM types of TypeScript.
  observer.observe({ type: 'event', durationThreshold: MIN_EVENT_MS } as PerformanceObserverInit);
  return () => observer.disconnect();
}
