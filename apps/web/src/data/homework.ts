export interface HomeworkMeta {
  /** URL slug, e.g. "1" → /homework/1 */
  slug: string;
  code: string;
  title: string;
  summary: string;
  weight: string;
}

export const HOMEWORK: readonly HomeworkMeta[] = [
  {
    slug: '1',
    code: 'HW 1',
    title: '#JusticeForHimassTanVuu Media Social Platform',
    summary: 'Signed-in evidence feed: stories carousel, signed direct uploads with optimistic posts and Pusher delta sync.',
    weight: '20%',
  },
  {
    slug: '2',
    code: 'HW 2',
    title: 'Web-Dev MCP Server & Self-Healing QA Agent',
    summary: 'Three typed MCP tools (secrets, live WCAG audit, a11y patch) driven by a bounded ToolLoopAgent with approvals.',
    weight: '20%',
  },
  {
    slug: '3',
    code: 'HW 3',
    title: 'Man Dan FC Streak Tracker, CI/CD & Observability',
    summary: 'Real-time losing-streak counter and relegation table, CI gates, Sentry RUM and Core Web Vitals.',
    weight: '20%',
  },
];

export function findHomework(slug: string | undefined): HomeworkMeta | undefined {
  return HOMEWORK.find((h) => h.slug === slug);
}
