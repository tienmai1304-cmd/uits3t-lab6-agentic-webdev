import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

type PageModule = Promise<{ default: ComponentType }>;

export interface BonusMeta {
  /** URL slug, e.g. "4" → /bonus/4 */
  slug: string;
  /** Short label, e.g. "Bonus A4". */
  code: string;
  title: string;
  summary: string;
  /** Loads the page chunk; a bonus is listed only once its page exists. */
  load: () => PageModule;
  /** `lazy(load)`, made once per entry so a re-render never reloads the chunk. */
  Page: LazyExoticComponent<ComponentType>;
}

export function defineBonus(meta: Omit<BonusMeta, 'Page'>): BonusMeta {
  return { ...meta, Page: lazy(meta.load) };
}

/**
 * Every bonus that has a page, in order. A new bonus adds one `defineBonus` entry here:
 * the home page section, the /bonus/:slug route and the pager pick it up from this list.
 */
export const BONUSES: readonly BonusMeta[] = [
  defineBonus({
    slug: '1',
    code: 'Bonus A1',
    title: 'Optimistic UI, idempotency & offline queue',
    summary: 'Posts appear at once, wait on your device while you are offline, and are stored exactly once, however often they are sent.',
    load: () => import('../bonus/Bonus1Idempotency'),
  }),
  defineBonus({
    slug: '2',
    code: 'Bonus A2',
    title: 'Polyglot persistence: PostgreSQL, MongoDB & Redis',
    summary: 'Moderators hide posts stored in MongoDB, PostgreSQL keeps the roles and an append-only log, and Redis limits uploads.',
    load: () => import('../bonus/Bonus2Polyglot'),
  }),
  defineBonus({
    slug: '3',
    code: 'Bonus A3',
    title: 'Pull request reviewer over Streamable HTTP MCP',
    summary: 'Every pull request gets one table with risky changes, accessibility and web vitals. It runs in GitHub Actions and can only advise.',
    load: () => import('../bonus/Bonus3Reviewer'),
  }),
  defineBonus({
    slug: '4',
    code: 'Bonus A4',
    title: 'Security, magic bytes & INP hardening',
    summary: 'Streamed text that keeps the page responsive, with the interaction delay measured live, and an upload check that reads the real file type.',
    load: () => import('../bonus/Bonus4Hardening'),
  }),
];

export function findBonus(slug: string | undefined, list: readonly BonusMeta[] = BONUSES): BonusMeta | undefined {
  return list.find((b) => b.slug === slug);
}
