import { useEffect, useEffectEvent, type RefObject } from 'react';

export interface VideoFrame {
  /** Timestamp of the frame on screen, in ms. More precise than video.currentTime. */
  mediaMs: number;
  /** Frames handed to the compositor so far; null when the browser cannot tell. */
  presented: number | null;
}

/**
 * Calls `onFrame` for every frame the browser actually shows, paused seeks
 * included. Where requestVideoFrameCallback is missing it falls back to
 * animation frames while playing plus the `seeked` event.
 */
export function useVideoFrames(ref: RefObject<HTMLVideoElement | null>, onFrame: (frame: VideoFrame) => void) {
  const report = useEffectEvent(onFrame);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;

    if (typeof video.requestVideoFrameCallback === 'function') {
      let handle = 0;
      const next: VideoFrameRequestCallback = (_now, meta) => {
        report({ mediaMs: meta.mediaTime * 1000, presented: meta.presentedFrames });
        handle = video.requestVideoFrameCallback(next);
      };
      handle = video.requestVideoFrameCallback(next);
      return () => video.cancelVideoFrameCallback(handle);
    }

    let raf = 0;
    const tick = () => {
      report({ mediaMs: video.currentTime * 1000, presented: null });
      raf = video.paused || video.ended ? 0 : requestAnimationFrame(tick);
    };
    const start = () => {
      if (raf === 0) tick();
    };
    video.addEventListener('play', start);
    video.addEventListener('seeked', start);
    return () => {
      video.removeEventListener('play', start);
      video.removeEventListener('seeked', start);
      cancelAnimationFrame(raf);
    };
  }, [ref]);
}
