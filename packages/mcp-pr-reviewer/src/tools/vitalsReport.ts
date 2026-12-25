import { z } from 'zod';
import { INPUT_FILES, readJsonInput } from '../inputs.ts';

/** web-vitals.json, written by collect/collect.ts from DevTools traces. null: the trace had no such event. */
export const VitalsSummary = z.object({
  pages: z
    .array(z.object({ route: z.string().max(200), lcpMs: z.number().nonnegative().nullable(), inpMs: z.number().nonnegative().nullable() }))
    .min(1)
    .max(50),
});
export type VitalsSummary = z.infer<typeof VitalsSummary>;

const Rating = z.enum(['good', 'needs improvement', 'poor', 'not measured']);
export type Rating = z.infer<typeof Rating>;
export const VitalsReportOutput = z.object({
  pagesMeasured: z.number().int(),
  worst: z.object({ lcp: Rating, inp: Rating }),
  pages: z.array(z.object({ route: z.string(), lcpMs: z.number().nullable(), lcp: Rating, inpMs: z.number().nullable(), inp: Rating })),
});
export type VitalsReport = z.infer<typeof VitalsReportOutput>;

/** Limits from https://web.dev/articles/vitals. */
const LIMITS = { lcp: [2500, 4000], inp: [200, 500] } as const;
const SEVERITY: readonly Rating[] = ['good', 'not measured', 'needs improvement', 'poor'];

export function rate(metric: keyof typeof LIMITS, ms: number | null): Rating {
  if (ms === null) return 'not measured';
  const [good, poor] = LIMITS[metric];
  return ms <= good ? 'good' : ms <= poor ? 'needs improvement' : 'poor';
}

const worstOf = (ratings: readonly Rating[]) => SEVERITY[Math.max(...ratings.map((r) => SEVERITY.indexOf(r)))]!;

export async function vitalsReport(inputDir: string): Promise<VitalsReport> {
  const { pages: measured } = await readJsonInput(inputDir, INPUT_FILES.vitals, VitalsSummary);
  const pages = measured.map(({ route, lcpMs, inpMs }) => ({ route, lcpMs, lcp: rate('lcp', lcpMs), inpMs, inp: rate('inp', inpMs) }));
  return { pagesMeasured: pages.length, worst: { lcp: worstOf(pages.map((p) => p.lcp)), inp: worstOf(pages.map((p) => p.inp)) }, pages };
}
