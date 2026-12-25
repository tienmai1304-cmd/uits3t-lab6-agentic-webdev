import { z } from 'zod';

/** The few fields that are read from a Chrome DevTools trace. */
const TraceEvent = z.object({
  name: z.string(),
  ph: z.string().optional(),
  ts: z.number(),
  args: z
    .object({
      frame: z.string().optional(),
      data: z
        .object({
          navigationId: z.string().optional(),
          isOutermostMainFrame: z.boolean().optional(),
          documentLoaderURL: z.string().optional(),
          interactionId: z.number().optional(),
          duration: z.number().optional(),
        })
        .optional(),
    })
    .optional(),
});

export interface TraceVitals {
  lcpMs: number | null;
  inpMs: number | null;
}

/**
 * LCP: the last "largest contentful paint" candidate of the navigation to `url`, from its navigationStart.
 * INP: the longest event that belongs to an interaction. With one click per page that is the INP.
 */
export function traceVitals(trace: unknown, url: string): TraceVitals {
  const raw = z.object({ traceEvents: z.array(z.unknown()) }).parse(trace).traceEvents;
  const events = raw.flatMap((e) => {
    const parsed = TraceEvent.safeParse(e);
    return parsed.success ? [parsed.data] : [];
  });
  const start = events.filter((e) => e.name === 'navigationStart' && e.args?.data?.documentLoaderURL === url).at(-1);
  const navigation = start?.args?.data?.navigationId;
  const paints = events.filter((e) => e.name === 'largestContentfulPaint::Candidate' && e.args?.data?.navigationId === navigation);
  const durations = events
    .filter((e) => e.name === 'EventTiming' && (e.args?.data?.interactionId ?? 0) > 0)
    .map((e) => e.args?.data?.duration ?? 0);
  return {
    lcpMs: start && navigation && paints.length > 0 ? (Math.max(...paints.map((p) => p.ts)) - start.ts) / 1000 : null,
    inpMs: durations.length > 0 ? Math.max(...durations) : null,
  };
}
