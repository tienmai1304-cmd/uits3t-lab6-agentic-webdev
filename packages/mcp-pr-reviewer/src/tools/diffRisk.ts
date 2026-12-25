import { scanForLeaks } from '@lab6/mcp-audit-server/scanners';
import { z } from 'zod';
import { parseDiff, type FileChange } from './parseDiff.ts';

export const DiffRiskOutput = z.object({
  filesChanged: z.number().int(),
  linesAdded: z.number().int(),
  linesRemoved: z.number().int(),
  testFilesChanged: z.number().int(),
  findingCount: z.number().int(),
  findings: z.array(
    z.object({
      rule: z.enum(['secret', 'env-file', 'forbidden-code', 'missing-tests', 'sensitive-file']),
      severity: z.enum(['high', 'medium', 'info']),
      file: z.string(),
      line: z.number().int().nullable(),
      message: z.string(),
    }),
  ),
});
export type DiffRisk = z.infer<typeof DiffRiskOutput>;
type Finding = DiffRisk['findings'][number];

const imported = (name: string) => new RegExp(`(?:from|import|require\\()\\s*['"]${name}['"]`);

/** The "Strictly forbidden" list of AGENTS.md, as far as one added line can show it. */
const FORBIDDEN: { re: RegExp; message: string; only?: RegExp }[] = [
  { re: imported('(?:gridfs-stream|multer-gridfs-storage)'), message: 'GridFS is retired: use presigned uploads' },
  { re: /\bGridFSBucket\b/, message: 'No binary storage in MongoDB: use presigned uploads' },
  { re: imported('firebase'), message: 'Firebase v8 namespaced SDK: import from firebase/app or firebase/auth' },
  { re: imported('form-data'), message: "Node-only package: use the browser's FormData", only: /^apps\/web\// },
  { re: /\bReactDOM\.(?:render|hydrate)\(/, message: 'Removed in React 19: use createRoot' },
  { re: /\bmakeStyles\(/, message: 'MUI v4 makeStyles is not allowed' },
  { re: /\bSSEServerTransport\b|\bserver\.tool\(/, message: 'MCP v1 API: use registerTool and Streamable HTTP' },
  { re: /\bmaxSteps\s*:/, message: 'Agent loops need stopWhen, not maxSteps' },
];

const CODE = /\.[cm]?[jt]sx?$/;
const TEST = /\.(?:test|spec)\.[cm]?[jt]sx?$/;
/** Planted defects and generated code: the same exceptions as `npm run audit:secrets` and ESLint. */
const SKIPPED = /(?:^|\/)(?:fixtures|generated)\//;
const SENSITIVE: { re: RegExp; message: string }[] = [
  { re: /^\.github\//, message: 'Changes what CI runs and what it may do' },
  { re: /^apps\/api\/src\/auth\//, message: 'Changes who may do what' },
  { re: /^apps\/api\/prisma\/migrations\//, message: 'Database migration: cannot be edited once it is applied' },
  { re: /^apps\/web\/security\//, message: 'Changes the security headers' },
];
/** Fewer new lines than this in a package need no test of their own. */
const UNTESTED_LINES = 10;
const MAX_FINDINGS = 50;
const ORDER = { high: 0, medium: 1, info: 2 } as const;

function lineFindings({ path, added }: FileChange): Finding[] {
  if (SKIPPED.test(path) || TEST.test(path)) return [];
  const findings: Finding[] = [];
  const add = (rule: Finding['rule'], line: number, message: string) => findings.push({ rule, severity: 'high', file: path, line, message });
  for (const { line, text } of added) {
    // With a .gitignore that covers .env, the scanner reports only what is inside the line.
    for (const leak of path === 'package-lock.json' ? [] : scanForLeaks([{ path, content: text }], '.env')) add('secret', line, `${leak.kind}: ${leak.excerpt}`);
    if (!CODE.test(path)) continue;
    for (const { re, message, only } of FORBIDDEN) if (re.test(text) && (!only || only.test(path))) add('forbidden-code', line, message);
  }
  return findings;
}

function missingTests(files: readonly FileChange[]): Finding[] {
  const areas = new Map<string, { source: number; tested: boolean }>();
  const area = (path: string) => /^(?:apps|packages)\/[^/]+/.exec(path)?.[0];
  for (const { path, added, status } of files) {
    // The browser tests live outside the web app.
    const name = path.startsWith('tests/') ? 'apps/web' : area(path);
    if (!name || status === 'deleted' || SKIPPED.test(path) || !CODE.test(path)) continue;
    const entry = areas.get(name) ?? { source: 0, tested: false };
    if (TEST.test(path)) entry.tested ||= added.length > 0;
    else if (path.includes('/src/')) entry.source += added.length;
    areas.set(name, entry);
  }
  return [...areas]
    .filter(([, { source, tested }]) => source >= UNTESTED_LINES && !tested)
    .map(([file, { source }]) => ({ rule: 'missing-tests', severity: 'medium', file, line: null, message: `${source} new lines of source and no changed test` }));
}

/** Rules only, no opinion: the same diff always gives the same findings. */
export function diffRisk(diff: string): DiffRisk {
  const files = parseDiff(diff);
  const findings: Finding[] = files.flatMap(lineFindings);
  for (const { path, status } of files) {
    if (status === 'deleted') continue;
    const name = path.split('/').at(-1)!;
    if (/^\.env(?:\..+)?$/.test(name) && name !== '.env.example') findings.push({ rule: 'env-file', severity: 'high', file: path, line: null, message: 'An .env file must not be committed' });
  }
  findings.push(...missingTests(files));
  for (const { re, message } of SENSITIVE) {
    const hit = files.filter((f) => re.test(f.path));
    if (hit.length > 0) findings.push({ rule: 'sensitive-file', severity: 'info', file: hit[0]!.path, line: null, message: hit.length > 1 ? `${message} (${hit.length} files)` : message });
  }
  findings.sort((a, b) => ORDER[a.severity] - ORDER[b.severity]);
  return {
    filesChanged: files.length,
    linesAdded: files.reduce((n, f) => n + f.added.length, 0),
    linesRemoved: files.reduce((n, f) => n + f.removedCount, 0),
    testFilesChanged: files.filter((f) => TEST.test(f.path)).length,
    findingCount: findings.length,
    findings: findings.slice(0, MAX_FINDINGS),
  };
}
