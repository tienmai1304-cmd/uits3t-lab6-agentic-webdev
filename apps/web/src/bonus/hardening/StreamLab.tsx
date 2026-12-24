import { useCallback, useEffect, useId, useRef, useState, type RefObject } from 'react';
import { delayDuring, eventTimingSupported, MIN_EVENT_MS, observeInteractions, type Delay, type RunWindow, type TimedEvent } from './interactionDelay';
import { usePageInp } from './pageInp';
import { BatchedPanel, NaivePanel, PARAGRAPH_COST_MS, TOKEN_COUNT, TOKENS_PER_SECOND, type Mode, type RunEnd } from './StreamPanel';

const NAME: Record<Mode, string> = { naive: 'Naive', batched: 'Batched' };
const NONE: Delay = { interactions: 0, worstMs: 0 };

/** Has its own state, so typing re-renders these controls only and never the streamed text. */
function TestControls({ inputRef }: { inputRef: RefObject<HTMLInputElement | null> }) {
  const [typed, setTyped] = useState('');
  const [clicks, setClicks] = useState(0);
  const id = useId();
  return (
    <>
      <div className="field">
        <label htmlFor={id}>Type here while a stream runs</label>
        <input id={id} ref={inputRef} value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
      </div>
      <button type="button" className="btn btn--accent" onClick={() => setClicks((n) => n + 1)}>
        Or click here: {clicks}
      </button>
    </>
  );
}

function PageInp() {
  const inp = usePageInp();
  return (
    <p className="mono page-inp">
      Page INP (whole visit, both runs and everything else): <strong>{inp ? `${Math.round(inp.value)} ms, ${inp.rating}` : 'no interaction yet'}</strong>
    </p>
  );
}

function Readout({ mode, started, end, delay }: { mode: Mode; started: boolean; end: RunEnd | undefined; delay: Delay }) {
  let slowest = 'not run yet';
  if (started && !eventTimingSupported()) slowest = 'this browser does not report it';
  else if (delay.interactions > 0) slowest = `${Math.round(delay.worstMs)} ms`;
  else if (started) slowest = `nothing above ${MIN_EVENT_MS} ms`;
  return (
    <dl className="stream-readout" aria-label={`${NAME[mode]} results`}>
      <div>
        <dt>Slowest interaction in this run</dt>
        <dd>{slowest}</dd>
      </div>
      <div>
        <dt>Screen updates</dt>
        <dd>{end ? `${end.updates} for ${end.tokens} tokens` : '–'}</dd>
      </div>
      <div>
        <dt>Time</dt>
        <dd>{end ? `${end.seconds.toFixed(1)} s${end.finished ? '' : ', stopped early'}` : '–'}</dd>
      </div>
    </dl>
  );
}

/** Runs one stream at a time and measures the interaction delay during that run only. */
export function StreamLab() {
  const [running, setRunning] = useState<Mode | null>(null);
  const [ends, setEnds] = useState<Partial<Record<Mode, RunEnd>>>({});
  const [delays, setDelays] = useState<Record<Mode, Delay>>({ naive: NONE, batched: NONE });
  const [status, setStatus] = useState('');
  const controls = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const windows = useRef<Partial<Record<Mode, RunWindow>>>({});
  const events = useRef<TimedEvent[]>([]);

  // Subscribed once: the last entries of a run arrive after its last paint, when it is already over.
  useEffect(
    () =>
      observeInteractions((fresh) => {
        events.current.push(...fresh.filter((e) => e.interactionId));
        const during = (mode: Mode) => {
          const run = windows.current[mode];
          return run ? delayDuring(run, events.current, controls.current) : NONE;
        };
        setDelays({ naive: during('naive'), batched: during('batched') });
      }),
    [],
  );

  const start = useCallback((mode: Mode) => {
    windows.current[mode] = { start: performance.now(), end: Infinity };
    setRunning(mode);
    setEnds((e) => ({ ...e, [mode]: undefined }));
    setDelays((d) => ({ ...d, [mode]: NONE }));
    setStatus(`${NAME[mode]} run started. Type in the field or click the button next to it.`);
    input.current?.focus();
  }, []);

  const end = useCallback((mode: Mode, result: RunEnd) => {
    const run = windows.current[mode];
    if (run) run.end = performance.now();
    setRunning(null);
    setEnds((e) => ({ ...e, [mode]: result }));
    setStatus(`${NAME[mode]} run ${result.finished ? 'finished' : 'stopped'}: ${result.updates} screen updates for ${result.tokens} tokens.`);
  }, []);

  const readout = (mode: Mode) => <Readout mode={mode} started={running === mode || ends[mode] !== undefined} end={ends[mode]} delay={delays[mode]} />;

  return (
    <section aria-labelledby="stream-title">
      <div className="section-head">
        <h2 id="stream-title">
          <span className="tag">Streaming and INP</span>
        </h2>
        <p>
          {TOKEN_COUNT} tokens at {TOKENS_PER_SECOND} per second, made in the browser. On both sides each paragraph takes {PARAGRAPH_COST_MS} ms to
          render on purpose, in place of the Markdown and highlighting of a real chat page. Run one side, use the controls until it ends,
          then do the same with the other side and compare.
        </p>
      </div>
      <div className="card card--muted stream-controls" ref={controls} role="group" aria-label="Test controls">
        <TestControls inputRef={input} />
      </div>
      <p role="status" className="stream-status">
        {status}
      </p>
      <div className="grid-2">
        <NaivePanel mode="naive" title="Naive: one render per token" description="Every token calls setState." blocked={running === 'batched'} onStart={start} onEnd={end}>
          {readout('naive')}
        </NaivePanel>
        <BatchedPanel
          mode="batched"
          title="Batched: one render per frame"
          description="useBatchedStream() collects tokens and renders them in a transition."
          blocked={running === 'naive'}
          onStart={start}
          onEnd={end}
        >
          {readout('batched')}
        </BatchedPanel>
      </div>
      <PageInp />
      <p className="muted">
        INP is one number for the whole page visit, so it cannot compare the two sides. Each side therefore shows its own slowest interaction, measured
        by the browser from the key press or click to the next paint.
      </p>
    </section>
  );
}
