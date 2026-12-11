/** Figures as stated in the Lab 6 handout (Exercise 3.2 slide); sources named there. */
export interface Stat {
  value: string;
  label: string;
  source: string;
}

export const STATS: readonly Stat[] = [
  { value: '−19%', label: 'entry-level (22–25) hiring in AI-exposed software roles', source: 'Stanford Digital Economy Lab, Aug 2026' },
  { value: '69.3%', label: 'of developers often meet plausible-but-wrong AI code', source: 'Stack Overflow Developer Survey 2026' },
  { value: '48%', label: 'of tech leads only trust AI PRs backed by automated tests', source: 'Lab 6 handout' },
  { value: '57.9%', label: 'industry adoption of PostgreSQL', source: 'Stack Overflow Developer Survey 2026' },
];

export interface Differentiator {
  id: string;
  title: string;
  detail: string;
  /** Where this repo demonstrates the skill. */
  evidence: { label: string; to: string };
}

export const DIFFERENTIATORS: readonly Differentiator[] = [
  {
    id: 'types',
    title: 'Strict typing & runtime schemas',
    detail: 'TypeScript strict plus Zod at every network and agent boundary.',
    evidence: { label: 'Ex 0.1 Zod auth forms', to: '/exercises/0-1' },
  },
  {
    id: 'components',
    title: 'Modern component architecture',
    detail: 'React 19, Vite, clear client/server boundaries, code-split routes.',
    evidence: { label: 'Ex 0.2 delta feed', to: '/exercises/0-2' },
  },
  {
    id: 'backend',
    title: 'Robust backend & security',
    detail: 'Bearer guards, signed uploads, magic-byte checks, CORS allowlists.',
    evidence: { label: 'Ex 1.2 API playground', to: '/exercises/1-2' },
  },
  {
    id: 'ci',
    title: 'Automated CI/CD & observability',
    detail: 'Vitest, Playwright, GitHub Actions gates; Sentry comes in Homework 3.',
    evidence: { label: 'Ex 3.1 CI gates', to: '/exercises/3-1' },
  },
  {
    id: 'verification',
    title: 'AI verification discipline',
    detail: 'Audit, test and log AI output instead of accepting it (AI_FAILURE_AUDIT.md).',
    evidence: { label: 'Ex 2.2 approval gate', to: '/exercises/2-2' },
  },
  {
    id: 'mcp',
    title: 'MCP tooling & accessibility',
    detail: 'Custom MCP servers for developers and WCAG 2.2 AA (European Accessibility Act).',
    evidence: { label: 'Ex 2.1 MCP server', to: '/exercises/2-1' },
  },
];

export interface ChecklistItem {
  id: string;
  text: string;
}

export const CHECKLIST: readonly ChecklistItem[] = [
  { id: 'explain-upload', text: 'I can explain the presigned upload boundary from memory, without AI.' },
  { id: 'why-gridfs', text: 'I can say why GridFS was retired and what replaced it.' },
  { id: 'teardown', text: 'I can write a Pusher subscription with full teardown and _id dedup.' },
  { id: 'zod', text: 'I validate untrusted input with Zod safeParse, not type assertions.' },
  { id: 'mcp', text: 'I can register an MCP tool with input/output schemas and isError frames.' },
  { id: 'agent-bounds', text: 'I can bound an agent with stopWhen and gate mutating tools.' },
  { id: 'tests-first', text: 'I write a failing test before fixing a bug.' },
  { id: 'audit-log', text: 'I log real AI failures with prompt, output, root cause and fix commit.' },
  { id: 'a11y', text: 'I check keyboard access and accessible names on everything I ship.' },
  { id: 'commits', text: 'My history is small atomic commits I can defend line by line.' },
];

export interface Challenge {
  id: string;
  title: string;
  context: string;
  answer: string;
}

export const CHALLENGES: readonly Challenge[] = [
  {
    id: 'A',
    title: 'Media upload vulnerability',
    context: 'Express 5 upload route vulnerable to GHSA-qvfw-j98x-7q72.',
    answer: 'Upgrade Multer to ≥ 2.3.0, add limits { fileSize: 5MB }, a synchronous fileFilter, and magic-byte sniffing before anything is persisted (apps/api/src/routes/avatar.ts).',
  },
  {
    id: 'B',
    title: 'Pusher feed race condition',
    context: 'Optimistic post and Pusher broadcast render the same card twice.',
    answer: 'Use a functional updater with atomic dedup: setPosts(prev => prev.some(p => p._id === doc._id) ? prev : [doc, ...prev]) (prependUnique).',
  },
  {
    id: 'C',
    title: 'MCP tool contract alignment',
    context: 'audit_wcag_route breaks client parsing.',
    answer: 'Declare outputSchema, return structuredContent matching it, and keep stdout pure JSON-RPC (logs to stderr only).',
  },
  {
    id: 'D',
    title: '90-second AI PR audit',
    context: 'Review a 20-line agent-written PR.',
    answer: 'Look for: missing response.ok check on fetch, stale closure in a useEffect, and req.body used without runtime schema validation.',
  },
];
