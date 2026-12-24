import { useId, useRef, useState } from 'react';
import { formatDate } from '../format';
import { preloadFor, useNearViewport } from '../hooks/useNearViewport';
import type { Reel, Telemetry } from '../schemas';
import { summarise } from '../telemetry';
import { RecoilHud } from './RecoilHud';

/** Text equivalent of the HUD, available without playing the video. */
function RecoilSummary({ telemetry }: { telemetry: Telemetry }) {
  const s = summarise(telemetry);
  return (
    <p className="reel-summary">
      Telemetry for {telemetry.weapon}: {s.shots} shots in {(s.sprayMs / 1000).toFixed(1)} s, peak climb {s.peakClimb.toFixed(1)}°, widest
      drift {s.widestDrift.toFixed(1)}°.
    </p>
  );
}

/** Captions arrive as text with the reel; a data: URL turns them into a track without another request. */
const captionsUrl = (vtt: string) => `data:text/vtt;charset=utf-8,${encodeURIComponent(vtt)}`;

/** Native controls (keyboard and screen reader support come with them), no autoplay. */
export function ReelPlayer({ reel, headingLevel = 2 }: { reel: Reel; headingLevel?: 2 | 3 }) {
  const id = useId();
  const videoRef = useRef<HTMLVideoElement>(null);
  const near = useNearViewport(videoRef);
  const [hud, setHud] = useState(true);
  const [failed, setFailed] = useState(false);
  const Heading = `h${headingLevel}` as const;
  const bundled = reel.sources.every((s) => s.src.startsWith('/'));

  return (
    <article className="reel" aria-labelledby={id}>
      <div className="reel-frame">
        <video
          ref={videoRef}
          className="reel-video"
          controls
          playsInline
          preload={preloadFor(near)}
          aria-labelledby={id}
          {...(bundled ? { poster: '/pulse/handcam-demo.webp' } : {})}
        >
          {reel.sources.map((s, i) => (
            // The error event of the last <source> means none of them can be played.
            <source key={s.src} src={s.src} type={s.type} onError={i === reel.sources.length - 1 ? () => setFailed(true) : undefined} />
          ))}
          <track kind="captions" srcLang="en" label="English" src={captionsUrl(reel.captionsVtt)} default />
        </video>
        {reel.telemetry && hud ? <RecoilHud telemetry={reel.telemetry} videoRef={videoRef} /> : null}
      </div>
      {failed ? (
        <p role="alert" className="field-error">
          This browser cannot play the clip. Try another browser, or read the telemetry summary below.
        </p>
      ) : null}
      <div className="reel-info">
        <div>
          <Heading id={id}>{reel.title}</Heading>
          <p className="dossier-meta">
            <time dateTime={reel.createdAt}>{formatDate(reel.createdAt)}</time>
          </p>
        </div>
        {reel.telemetry ? (
          <button type="button" className="btn btn--ghost" aria-pressed={hud} onClick={() => setHud((on) => !on)}>
            Recoil overlay
          </button>
        ) : null}
      </div>
      {reel.telemetry ? <RecoilSummary telemetry={reel.telemetry} /> : null}
    </article>
  );
}
