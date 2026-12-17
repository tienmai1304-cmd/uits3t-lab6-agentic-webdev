import { describe, expect, it } from 'vitest';
import type { Sample } from './schemas';
import { cumulativeShots, readingAt, sampleIndexAt, summarise } from './telemetry';

const samples: Sample[] = [
  [0, 0, 0, 0],
  [100, 0, 1, 1],
  [200, -2, 3, 1],
  [400, -2, 5, 0],
];
const shots = cumulativeShots(samples);

describe('telemetry lookups', () => {
  it('finds the last sample at or before a time', () => {
    expect([-1, 0, 99, 100, 250, 9999].map((ms) => sampleIndexAt(samples, ms))).toEqual([-1, 0, 0, 1, 2, 3]);
  });

  it('interpolates offsets between samples and counts shots so far', () => {
    expect(readingAt(samples, shots, 150)).toEqual({ x: -1, y: 2, shots: 1 });
    expect(readingAt(samples, shots, 200)).toEqual({ x: -2, y: 3, shots: 2 });
  });

  it('holds the first and last values outside the recording', () => {
    expect(readingAt(samples, shots, -50)).toEqual({ x: 0, y: 0, shots: 0 });
    expect(readingAt(samples, shots, 5000)).toEqual({ x: -2, y: 5, shots: 2 });
  });

  it('agrees with a linear scan on a long recording', () => {
    const long: Sample[] = Array.from({ length: 1800 }, (_, i) => [i * 16.67, 0, 0, 0]);
    for (let ms = 0; ms < 30_000; ms += 777) {
      expect(sampleIndexAt(long, ms)).toBe(long.filter((s) => s[0] <= ms).length - 1);
    }
  });

  it('summarises a recording for the text alternative', () => {
    expect(summarise({ weapon: 'x', samples })).toEqual({ shots: 2, sprayMs: 100, peakClimb: 5, widestDrift: 2 });
  });
});
