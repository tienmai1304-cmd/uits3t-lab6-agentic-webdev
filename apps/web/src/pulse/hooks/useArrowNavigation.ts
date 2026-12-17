import { useEffect, useRef } from 'react';

const STEP: Record<string, (i: number, last: number) => number> = {
  ArrowDown: (i, last) => Math.min(i + 1, last),
  ArrowRight: (i, last) => Math.min(i + 1, last),
  ArrowUp: (i) => Math.max(i - 1, 0),
  ArrowLeft: (i) => Math.max(i - 1, 0),
  Home: () => 0,
  End: (_i, last) => last,
};

/**
 * Arrow/Home/End move focus between the elements matching `selector` inside the
 * returned ref. It is an addition to Tab, not a replacement: items stay in the
 * tab order, and keys are only handled while one of the items has focus
 * (WCAG 2.1.4), so typing in a nearby field is never intercepted.
 */
export function useArrowNavigation<T extends HTMLElement>(selector: string) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const step = STEP[event.key];
      if (!step || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const items = [...root.querySelectorAll<HTMLElement>(selector)];
      const index = items.findIndex((el) => el === document.activeElement);
      if (index === -1) return;
      event.preventDefault();
      items[step(index, items.length - 1)]?.focus();
    };
    root.addEventListener('keydown', onKeyDown);
    return () => root.removeEventListener('keydown', onKeyDown);
  }, [selector]);
  return ref;
}
