import type { Page } from '@playwright/test';

/** Every lab page. The Pulse pages have the same checks in pulse.spec.ts. */
export const LAB_PAGES = [
  '/',
  '/exercises/0-1',
  '/exercises/0-2',
  '/exercises/1-1',
  '/exercises/1-2',
  '/exercises/2-1',
  '/exercises/2-2',
  '/exercises/3-1',
  '/exercises/3-2',
  '/homework/1',
  '/homework/2',
  '/homework/3',
  '/bonus/1',
  '/bonus/2',
  '/bonus/3',
  '/bonus/4',
];

/**
 * Links and controls smaller than 44×44 CSS px. A link inside a sentence is exempt (WCAG 2.5.8),
 * and a checkbox counts together with its label, because the label can be clicked too.
 */
export function targetsBelow44(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const inSentence = (el: Element) => {
      if (el.tagName !== 'A' || getComputedStyle(el).display !== 'inline') return false;
      const block = el.closest('p, li, dd, td');
      return block !== null && block.textContent!.trim().length > el.textContent!.trim().length;
    };
    return [...document.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, summary')]
      .filter((el) => el.checkVisibility({ visibilityProperty: true }) && !el.closest('.skip-link') && !inSentence(el))
      .map((el) => {
        const boxes = [el, ...((el as HTMLInputElement).labels ?? [])].map((x) => x.getBoundingClientRect());
        const own = boxes[0]!;
        const toggles = el instanceof HTMLInputElement && ['checkbox', 'radio'].includes(el.type);
        const width = toggles ? Math.max(...boxes.map((b) => b.right)) - Math.min(...boxes.map((b) => b.left)) : own.width;
        const height = toggles ? Math.max(...boxes.map((b) => b.height)) : own.height;
        return { el, width, height };
      })
      .filter(({ width, height }) => width > 0 && (width < 43.5 || height < 43.5))
      .map(({ el, width, height }) => `${el.tagName.toLowerCase()}.${el.className} "${el.textContent!.trim().slice(0, 30)}" ${Math.round(width)}×${Math.round(height)}`);
  });
}

export interface TabWalk {
  /** Focusable elements that Tab never reached. */
  missed: string[];
  /** Elements that got focus without a visible ring. */
  withoutRing: string[];
  /** True when Tab came back to the first element, so nothing holds the focus. */
  cameRound: boolean;
}

/** Presses Tab from the top of the page until the first element has focus again. */
export async function walkWithTab(page: Page): Promise<TabWalk> {
  const total = await page.evaluate(() => {
    const name = (el: Element) => `${el.tagName.toLowerCase()} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 40)}"`;
    const all = [...document.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, summary, video[controls], [tabindex]')].filter(
      (el) => el.tabIndex >= 0 && !el.matches(':disabled') && el.checkVisibility({ visibilityProperty: true }),
    );
    const w = window as unknown as { walk: { all: HTMLElement[]; seen: Set<Element>; bare: string[]; first: Element | null; name: typeof name } };
    w.walk = { all, seen: new Set(), bare: [], first: null, name };
    return all.length;
  });
  let cameRound = false;
  // A <video controls> takes several Tabs for its own buttons, hence the reserve.
  for (let i = 0; i < total * 2 + 20 && !cameRound; i += 1) {
    await page.keyboard.press('Tab');
    cameRound = await page.evaluate(() => {
      const { walk } = window as unknown as { walk: { seen: Set<Element>; bare: string[]; first: Element | null; name: (el: Element) => string } };
      const el = document.activeElement;
      if (!el || el === document.body) return false;
      if (el === walk.first) return walk.seen.size > 1;
      walk.first ??= el;
      if (!walk.seen.has(el)) {
        const style = getComputedStyle(el);
        const ring = style.boxShadow !== 'none' || (style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 2);
        if (!ring) walk.bare.push(walk.name(el));
      }
      walk.seen.add(el);
      return false;
    });
  }
  return page.evaluate((round) => {
    const { walk } = window as unknown as { walk: { all: HTMLElement[]; seen: Set<Element>; bare: string[]; name: (el: Element) => string } };
    return { missed: walk.all.filter((el) => !walk.seen.has(el)).map(walk.name), withoutRing: walk.bare, cameRound: round };
  }, cameRound);
}
