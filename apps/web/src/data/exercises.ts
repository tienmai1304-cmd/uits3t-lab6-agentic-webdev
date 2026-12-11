export interface ExerciseMeta {
  /** URL slug, e.g. "0-1" → /exercises/0-1 */
  slug: string;
  code: string;
  title: string;
  summary: string;
  sprint?: string;
}

export const EXERCISES: readonly ExerciseMeta[] = [
  {
    slug: '0-1',
    code: '0.1',
    title: 'React 19 createRoot, TS Strict & Auth Hygiene',
    summary: 'Kill ReactDOM.render and keystroke auth storms; accessible <dialog> auth with Zod + Firebase modular.',
    sprint: 'Sprint 1',
  },
  {
    slug: '0-2',
    code: '0.2',
    title: 'Native FormData, Stable Keys & Delta Feed Sync',
    summary: 'Social evidence feed with usePusherDelta, _id dedup, clean teardown and semantic buttons.',
    sprint: 'Sprint 1',
  },
  {
    slug: '1-1',
    code: '1.1',
    title: 'Replacing GridFS with Presigned Storage',
    summary: 'Direct-to-bucket upload flow: sign → PUT binary → persist CDN pointer.',
    sprint: 'Sprint 2',
  },
  {
    slug: '1-2',
    code: '1.2',
    title: 'Express 5 Signing API & Multer Security',
    summary: 'Bearer guard, Zod limits, magic-byte sniffing, Mongoose 8 Post schema with indexes.',
    sprint: 'Sprint 2',
  },
  {
    slug: '2-1',
    code: '2.1',
    title: 'Custom MCP Server (v2 SDK)',
    summary: 'check_env_leaks + audit_wcag_buttons tools with structuredContent and isError frames.',
    sprint: 'Sprint 3',
  },
  {
    slug: '2-2',
    code: '2.2',
    title: 'ToolLoopAgent & Playwright MCP',
    summary: 'Bounded QA agent loop with isStepCount and human approval for patches.',
    sprint: 'Sprint 3',
  },
  {
    slug: '3-1',
    code: '3.1',
    title: 'AGENTS.md Standard & CI Gates',
    summary: 'Repo governance plus typecheck → lint → Vitest → Playwright pipeline.',
    sprint: 'Sprint 3',
  },
  {
    slug: '3-2',
    code: '3.2',
    title: 'Job-Winning Web Dev Skills in 2026',
    summary: 'Data-backed differentiators and a personal readiness self-audit.',
  },
];

export function findExercise(slug: string | undefined): ExerciseMeta | undefined {
  return EXERCISES.find((e) => e.slug === slug);
}
