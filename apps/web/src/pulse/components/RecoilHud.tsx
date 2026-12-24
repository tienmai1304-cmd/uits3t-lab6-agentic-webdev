import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { useVideoFrames } from '../hooks/useVideoFrames';
import type { Telemetry } from '../schemas';
import { cumulativeShots, readingAt, sampleIndexAt } from '../telemetry';

const TEXT_INTERVAL_MS = 100;
const degrees = (n: number) => `${n.toFixed(1)}°`;

/**
 * Recoil overlay, drawn in step with the frames the video really shows. It can run
 * at 60 updates a second, so it writes to its own SVG and text nodes through refs:
 * no React render per frame, and the page stays responsive to input. The drawing is
 * hidden from assistive technology; RecoilSummary says the same in text.
 */
export function RecoilHud({ telemetry, videoRef }: { telemetry: Telemetry; videoRef: RefObject<HTMLVideoElement | null> }) {
  const trailRef = useRef<SVGPolylineElement>(null);
  const dotRef = useRef<SVGCircleElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);
  const meter = useRef({ textAt: -Infinity, frames: 0, at: 0, fps: null as number | null });
  const textTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(textTimer.current), []);

  const { samples } = telemetry;
  const { shots, points, viewBox, unit } = useMemo(() => {
    const xs = samples.map((s) => s[1]);
    const ys = samples.map((s) => -s[2]); // SVG y grows downwards, recoil climbs up.
    const reach = Math.max(1, ...xs.map(Math.abs), ...ys.map(Math.abs)) * 1.15;
    return {
      shots: cumulativeShots(samples),
      points: samples.map((s) => `${s[1]},${-s[2]}`),
      viewBox: `${-reach} ${-reach} ${reach * 2} ${reach * 1.4}`,
      unit: reach / 40,
    };
  }, [samples]);

  useVideoFrames(videoRef, ({ mediaMs, presented }) => {
    const reading = readingAt(samples, shots, mediaMs);
    const index = sampleIndexAt(samples, mediaMs);
    dotRef.current?.setAttribute('cx', String(reading.x));
    dotRef.current?.setAttribute('cy', String(-reading.y));
    trailRef.current?.setAttribute('points', points.slice(0, index + 1).join(' '));

    const now = performance.now();
    const m = meter.current;
    const seeked = now - m.textAt > 1000;
    if (presented !== null && now - m.at >= 500) {
      m.fps = seeked ? null : Math.round(((presented - m.frames) * 1000) / (now - m.at));
      m.frames = presented;
      m.at = now;
    }
    // Numbers that change 60 times a second cannot be read; ten times is enough.
    // A frame that comes too early is written later, not dropped: after a paused seek it is the last one.
    const write = () => {
      if (!textRef.current) return;
      m.textAt = performance.now();
      textRef.current.textContent =
        `${(mediaMs / 1000).toFixed(2)} s  shots ${reading.shots}/${shots[shots.length - 1]}\n` +
        `climb ${degrees(reading.y)}  drift ${degrees(reading.x)}` +
        (m.fps === null ? '' : `\n${m.fps} fps shown`);
    };
    clearTimeout(textTimer.current);
    const wait = m.textAt + TEXT_INTERVAL_MS - now;
    if (wait <= 0) write();
    else textTimer.current = setTimeout(write, wait);
  });

  return (
    <div className="hud" aria-hidden="true">
      <svg className="hud-plot" viewBox={viewBox}>
        <path d={`M ${-unit * 40} 0 H ${unit * 40} M 0 ${-unit * 40} V ${unit * 16}`} stroke="#ffffff" strokeOpacity="0.35" strokeWidth={unit * 0.4} />
        <polyline points={points.join(' ')} fill="none" stroke="#ffffff" strokeOpacity="0.3" strokeWidth={unit * 0.8} />
        <polyline ref={trailRef} fill="none" stroke="#b9ff66" strokeWidth={unit * 1.2} />
        <circle ref={dotRef} r={unit * 2.2} fill="#b9ff66" />
      </svg>
      <span ref={textRef} className="hud-text" />
    </div>
  );
}
