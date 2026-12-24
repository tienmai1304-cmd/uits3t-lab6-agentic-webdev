import { memo, startTransition, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useBatchedStream, type TokenSink } from '../../hooks/useBatchedStream';
import { sampleTokens, startTokenStream } from './tokenStream';

export const TOKEN_COUNT = 400;
export const TOKENS_PER_SECOND = 100;
/** Stands in for the Markdown and highlighting work of a real chat page. The same on both sides. */
export const PARAGRAPH_COST_MS = 3;

export type Mode = 'naive' | 'batched';

/** What most first drafts do: one state update, and so one render, per token. */
function useNaiveStream(): TokenSink {
  const [text, setText] = useState('');
  const push = useCallback((token: string) => setText((shown) => shown + token), []);
  const finish = useCallback(() => {}, []);
  const reset = useCallback(() => setText(''), []);
  return useMemo(() => ({ text, push, finish, reset }), [text, push, finish, reset]);
}

/** Paragraphs and words with their position, a stable key because the text only grows. */
function splitText(text: string) {
  const paragraphs: { at: number; words: { at: number; word: string }[] }[] = [];
  let at = 0;
  for (const line of text.split('\n')) {
    const words: { at: number; word: string }[] = [];
    const start = at;
    for (const word of line.split(' ')) {
      words.push({ at, word });
      at += word.length + 1;
    }
    paragraphs.push({ at: start, words });
  }
  return paragraphs;
}

function spend(ms: number) {
  const until = performance.now() + ms;
  while (performance.now() < until);
}

/** A component of its own: between two of them React can pause a transition, but not a normal update. */
function Paragraph({ words }: { words: { at: number; word: string }[] }) {
  spend(PARAGRAPH_COST_MS);
  return <p>{words.map(({ at, word }) => (word.endsWith('.') ? <strong key={at}>{word} </strong> : <span key={at}>{word} </span>))}</p>;
}

/** Both panels use this same view. Like most Markdown views it renders the whole answer again each time. */
const StreamText = memo(function StreamText({ text, onUpdate }: { text: string; onUpdate: () => void }) {
  useEffect(() => {
    if (text) onUpdate();
  }, [text, onUpdate]);
  return splitText(text).map(({ at, words }) => <Paragraph key={at} words={words} />);
});

export interface RunEnd {
  tokens: number;
  updates: number;
  seconds: number;
  finished: boolean;
}

interface PanelProps {
  mode: Mode;
  title: string;
  description: string;
  /** The other panel is running. */
  blocked: boolean;
  onStart: (mode: Mode) => void;
  onEnd: (mode: Mode, end: RunEnd) => void;
  children: React.ReactNode;
}

function Panel({ mode, title, description, blocked, onStart, onEnd, children, sink }: PanelProps & { sink: TokenSink }) {
  const [running, setRunning] = useState(false);
  const [ended, setEnded] = useState<Omit<RunEnd, 'updates'> | null>(null);
  const stop = useRef<((finished: boolean) => void) | null>(null);
  const updates = useRef(0);
  const countUpdate = useCallback(() => void (updates.current += 1), []);
  const { push, finish, reset, text } = sink;

  const cancel = useRef<(() => void) | null>(null);
  useEffect(() => () => cancel.current?.(), []);

  useEffect(() => {
    if (ended) onEnd(mode, { ...ended, updates: updates.current });
  }, [ended, mode, onEnd]);

  function start() {
    reset();
    updates.current = 0;
    setRunning(true);
    onStart(mode);
    const began = performance.now();
    let tokens = 0;
    const end = (finished: boolean) => {
      cancel.current?.();
      cancel.current = null;
      stop.current = null;
      finish();
      setRunning(false);
      // In the same transition as the last tokens, so the count below includes their render.
      startTransition(() => setEnded({ tokens, seconds: (performance.now() - began) / 1000, finished }));
    };
    stop.current = end;
    cancel.current = startTokenStream({
      tokens: sampleTokens(TOKEN_COUNT),
      perSecond: TOKENS_PER_SECOND,
      onToken: (token) => {
        tokens += 1;
        push(token);
      },
      onEnd: () => end(true),
    });
  }

  return (
    <section className="card stream-panel" aria-labelledby={`stream-${mode}`}>
      <h3 id={`stream-${mode}`}>{title}</h3>
      <p>{description}</p>
      <button type="button" className="btn" disabled={blocked} onClick={() => (running ? stop.current?.(false) : start())}>
        {running ? `Stop ${mode} run` : `Run ${mode}`}
      </button>
      {/* Not a live region: a screen reader would read every word. The status line reports the end. */}
      <div className="stream-text" role="region" aria-label={`${title}: streamed text`} tabIndex={0}>
        <StreamText text={text} onUpdate={countUpdate} />
      </div>
      {children}
    </section>
  );
}

export function NaivePanel(props: PanelProps) {
  return <Panel {...props} sink={useNaiveStream()} />;
}

export function BatchedPanel(props: PanelProps) {
  return <Panel {...props} sink={useBatchedStream()} />;
}
