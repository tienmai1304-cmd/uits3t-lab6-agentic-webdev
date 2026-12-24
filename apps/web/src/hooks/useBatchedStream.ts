import { startTransition, useCallback, useEffect, useMemo, useRef, useState } from 'react';

export interface TokenSink {
  text: string;
  /** Takes one token. Cheap: it only fills a buffer. */
  push: (token: string) => void;
  /** End of the stream: shows what is still in the buffer without waiting for a frame. */
  finish: () => void;
  /** Empties the text and the buffer. Call it before a new stream starts. */
  reset: () => void;
}

/**
 * Collects streamed tokens and renders them at most once per animation frame, inside a
 * transition, so that React can interrupt that render for a click or a key press.
 *
 * A background tab gets no animation frames. Tokens then wait in the buffer until the tab is
 * visible again or the stream ends, whichever comes first; none is dropped.
 */
export function useBatchedStream(): TokenSink {
  const [text, setText] = useState('');
  const buffer = useRef<string[]>([]);
  const frame = useRef<number | null>(null);
  const mounted = useRef(false);

  const cancel = useCallback(() => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
  }, []);

  const flush = useCallback(() => {
    cancel();
    if (buffer.current.length === 0) return;
    // Taken out here and not in the updater: StrictMode calls updaters twice.
    const chunk = buffer.current.join('');
    buffer.current = [];
    startTransition(() => setText((shown) => shown + chunk));
  }, [cancel]);

  const schedule = useCallback(() => {
    if (mounted.current && frame.current === null) frame.current = requestAnimationFrame(flush);
  }, [flush]);

  useEffect(() => {
    mounted.current = true;
    // StrictMode unmounts and mounts once more: tokens that arrived before still need a frame.
    if (buffer.current.length > 0) schedule();
    return () => {
      mounted.current = false;
      cancel();
    };
  }, [cancel, schedule]);

  const push = useCallback(
    (token: string) => {
      buffer.current.push(token);
      schedule();
    },
    [schedule],
  );

  const reset = useCallback(() => {
    cancel();
    buffer.current = [];
    setText('');
  }, [cancel]);

  return useMemo(() => ({ text, push, finish: flush, reset }), [text, push, flush, reset]);
}
