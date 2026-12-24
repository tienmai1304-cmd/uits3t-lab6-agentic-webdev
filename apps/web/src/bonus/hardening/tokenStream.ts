const WORDS = ['the', 'agent', 'reads', 'a', 'file,', 'checks', 'types', 'and', 'writes', 'tests', 'before', 'any', 'fix.', 'Then', 'it', 'reports', 'what', 'failed', 'with', 'evidence.'] as const;
const PARAGRAPH = 20;

/** The same made-up answer every time (no AI, no network), one word per token. */
export function sampleTokens(count: number): string[] {
  let state = 7;
  return Array.from({ length: count }, (_, i) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const word = WORDS[(state >>> 16) % WORDS.length]!;
    return (i + 1) % PARAGRAPH === 0 ? `${word}\n` : `${word} `;
  });
}

export interface TokenStreamOptions {
  tokens: readonly string[];
  perSecond: number;
  onToken: (token: string) => void;
  onEnd: () => void;
}

/**
 * Delivers tokens at a steady rate, each in a task of its own, like chunks from a network.
 * (Several in one task would be batched by React and hide the problem this page shows.)
 * When the page cannot keep up, tokens arrive late but never get lost. Returns `stop`.
 */
export function startTokenStream({ tokens, perSecond, onToken, onEnd }: TokenStreamOptions): () => void {
  const started = performance.now();
  const { port1, port2 } = new MessageChannel();
  let sent = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;

  const stop = () => {
    stopped = true;
    clearTimeout(timer);
    port1.close();
  };
  const next = () => {
    if (stopped) return;
    if (sent >= tokens.length) {
      stop();
      onEnd();
      return;
    }
    if (sent < ((performance.now() - started) / 1000) * perSecond) {
      onToken(tokens[sent]!);
      sent += 1;
      port2.postMessage(null);
    } else {
      timer = setTimeout(next, 4);
    }
  };
  port1.onmessage = next;
  next();
  return stop;
}
