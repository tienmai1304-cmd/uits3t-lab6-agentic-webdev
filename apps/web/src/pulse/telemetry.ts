import type { Sample, Telemetry } from './schemas';

export interface RecoilReading {
  /** Offset from the aim point in degrees, interpolated between samples. */
  x: number;
  y: number;
  /** Shots fired up to and including this moment. */
  shots: number;
}

/** Index of the last sample at or before `ms`, or -1. Binary search: this runs on every video frame. */
export function sampleIndexAt(samples: readonly Sample[], ms: number): number {
  let low = 0;
  let high = samples.length - 1;
  let found = -1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (samples[mid]![0] <= ms) {
      found = mid;
      low = mid + 1;
    } else high = mid - 1;
  }
  return found;
}

/** Running shot totals, computed once per recording. */
export function cumulativeShots(samples: readonly Sample[]): number[] {
  let total = 0;
  return samples.map((s) => (total += s[3]));
}

export function readingAt(samples: readonly Sample[], shots: readonly number[], ms: number): RecoilReading {
  const i = sampleIndexAt(samples, ms);
  const a = samples[Math.max(i, 0)]!;
  const b = samples[i + 1];
  const ratio = i < 0 || !b ? 0 : (ms - a[0]) / (b[0] - a[0]);
  return {
    x: b ? a[1] + (b[1] - a[1]) * ratio : a[1],
    y: b ? a[2] + (b[2] - a[2]) * ratio : a[2],
    shots: i < 0 ? 0 : shots[i]!,
  };
}

export interface RecoilSummary {
  shots: number;
  /** Time between the first and the last shot. */
  sprayMs: number;
  peakClimb: number;
  widestDrift: number;
}

/** The text version of the HUD drawing. */
export function summarise({ samples }: Telemetry): RecoilSummary {
  const fired = samples.filter((s) => s[3] === 1);
  return {
    shots: fired.length,
    sprayMs: fired.length > 1 ? fired[fired.length - 1]![0] - fired[0]![0] : 0,
    peakClimb: Math.max(...samples.map((s) => s[2])),
    widestDrift: Math.max(...samples.map((s) => Math.abs(s[1]))),
  };
}
