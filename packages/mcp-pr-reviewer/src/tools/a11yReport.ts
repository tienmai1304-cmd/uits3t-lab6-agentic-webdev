import { parseA11ySnapshot } from '@lab6/mcp-audit-server/a11y';
import { z } from 'zod';
import { INPUT_FILES, readJsonInput } from '../inputs.ts';

/** a11y-snapshots.json, written by collect/collect.ts. */
export const A11ySnapshots = z.object({
  pages: z.array(z.object({ route: z.string().max(200), snapshot: z.string().max(500_000) })).min(1).max(50),
});
export type A11ySnapshots = z.infer<typeof A11ySnapshots>;

export const A11yReportOutput = z.object({
  pagesChecked: z.number().int(),
  violationCount: z.number().int(),
  violations: z.array(z.object({ route: z.string(), rule: z.string(), wcag: z.string(), message: z.string() })),
});
export type A11yReport = z.infer<typeof A11yReportOutput>;

const MAX_VIOLATIONS = 50;

export async function a11yReport(inputDir: string): Promise<A11yReport> {
  const { pages } = await readJsonInput(inputDir, INPUT_FILES.a11y, A11ySnapshots);
  const violations = pages.flatMap(({ route, snapshot }) => {
    const { nodes, violations: found } = parseA11ySnapshot(snapshot);
    // An empty snapshot has no violations either: that must not look like a pass.
    if (nodes.length === 0) throw new Error(`The accessibility snapshot of ${route} is empty`);
    return found.map(({ rule, wcag, snippet, message }) => ({ route, rule, wcag, message: `${snippet}: ${message}` }));
  });
  return { pagesChecked: pages.length, violationCount: violations.length, violations: violations.slice(0, MAX_VIOLATIONS) };
}
