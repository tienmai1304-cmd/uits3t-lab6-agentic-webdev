import { z } from 'zod';

/** [time in ms, horizontal offset °, vertical offset °, 1 when a shot was fired on this sample]. */
const Sample = z.tuple([z.number().min(0).max(600_000), z.number().min(-90).max(90), z.number().min(-90).max(90), z.literal([0, 1])]);

/** Recoil recording that goes with a reel. 1800 samples = 30 s at 60 Hz, about 40 kB of JSON. */
export const TelemetrySchema = z.strictObject({
  weapon: z.string().trim().min(1).max(40),
  samples: z
    .array(Sample)
    .min(2)
    .max(1800)
    .refine((list) => list.every((s, i) => i === 0 || s[0] > list[i - 1]![0]), 'Sample times must increase'),
});
export type Telemetry = z.infer<typeof TelemetrySchema>;

const round = (n: number) => Math.round(n * 100) / 100;

/**
 * Deterministic synthetic spray: 5 s at 60 Hz, 20 shots from t = 1 s, 100 ms apart.
 * The demo video was rendered from these same samples, so HUD and picture line up.
 */
export function demoTelemetry(): Telemetry {
  const samples: Telemetry['samples'] = [];
  let x = 0;
  let y = 0;
  let shot = -1;
  for (let frame = 0; frame < 300; frame++) {
    const t = (frame * 1000) / 60;
    const due = Math.floor((t - 1000) / 100);
    const fired = due > shot && due >= 0 && due < 20;
    if (fired) {
      shot = due;
      // Climb that flattens out, then sideways drift that changes direction.
      y += due < 9 ? 0.62 - due * 0.05 : 0.04;
      x += due < 5 ? 0.06 : due < 13 ? -0.31 : 0.36;
    } else if (due >= 20) {
      x *= 0.95;
      y *= 0.95;
    }
    samples.push([round(t), round(x), round(y), fired ? 1 : 0]);
  }
  return { weapon: 'Synthetic rifle', samples };
}
