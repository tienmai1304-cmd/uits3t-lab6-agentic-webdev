import { useEffect, useState, type RefObject } from 'react';

/**
 * Becomes true once the element comes within one screen of the viewport, and
 * stays true. Used for `preload`: distant reels cost no bytes at all.
 */
export function useNearViewport(ref: RefObject<Element | null>): boolean {
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || near || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setNear(true);
      },
      { rootMargin: '100% 0px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref, near]);
  return near;
}

/** `metadata` for nearby reels, `none` for the rest and for people who asked to save data. */
export function preloadFor(near: boolean, saveData = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData ?? false) {
  return near && !saveData ? 'metadata' : 'none';
}
