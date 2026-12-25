import { describe, expect, it } from 'vitest';
import { traceVitals } from './traceVitals.ts';

const URL = 'http://localhost:4173/x';
const start = (ts: number, documentLoaderURL: string, navigationId: string) => ({ name: 'navigationStart', ph: 'R', ts, args: { data: { documentLoaderURL, navigationId } } });
const paint = (ts: number, navigationId: string) => ({ name: 'largestContentfulPaint::Candidate', ph: 'R', ts, args: { data: { navigationId } } });
const event = (duration: number, interactionId: number) => ({ name: 'EventTiming', ph: 'b', ts: 0, args: { data: { duration, interactionId } } });

describe('traceVitals', () => {
  it('takes the last LCP candidate of the right navigation, and the slowest interaction', () => {
    const traceEvents = [
      start(500, '', 'blank'), start(1_000, URL, 'a'), paint(201_000, 'a'), paint(301_000, 'a'), paint(900_000, 'blank'),
      event(999, 0), event(24, 7), event(48, 8), { name: 'EventTiming', ph: 'e', ts: 0, args: {} }, { odd: true },
    ];
    expect(traceVitals({ traceEvents }, URL)).toEqual({ lcpMs: 300, inpMs: 48 });
  });

  it('says null when the trace has no such event, instead of zero', () => {
    expect(traceVitals({ traceEvents: [start(1, URL, 'a')] }, URL)).toEqual({ lcpMs: null, inpMs: null });
    expect(traceVitals({ traceEvents: [paint(5, 'a')] }, URL).lcpMs).toBeNull();
  });
});
