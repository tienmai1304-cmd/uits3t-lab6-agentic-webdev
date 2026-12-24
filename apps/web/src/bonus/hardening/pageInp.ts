import { useSyncExternalStore } from 'react';
import { onINP, type INPMetric } from 'web-vitals';

let latest: Pick<INPMetric, 'value' | 'rating'> | null = null;
let started = false;
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (!started) {
    // web-vitals has no unsubscribe, so it is started once and shared.
    started = true;
    onINP(
      (metric) => {
        latest = { value: metric.value, rating: metric.rating };
        listeners.forEach((l) => l());
      },
      { reportAllChanges: true },
    );
  }
  return () => void listeners.delete(listener);
}

/** INP of the page so far, or null before the first interaction. One value for everything on it. */
export const usePageInp = () => useSyncExternalStore(subscribe, () => latest);
