import { ApiError } from '../../lib/http';
import type { Post } from '../../types/post';
import type { OutboxRecord, OutboxStore } from './outboxStore';
import { tabLock, type RunLocked } from './tabLock';

export interface SendContext {
  signal: AbortSignal;
  onProgress: (percent: number) => void;
}
/** One complete attempt: new token, new upload signature, upload, save. */
export type SendPost = (record: OutboxRecord, ctx: SendContext) => Promise<Post>;

export interface FlushOptions {
  store: OutboxStore;
  uid: string;
  send: SendPost;
  /** Ends when the account changes or the page is left. What was not sent stays queued. */
  signal: AbortSignal;
  /** Wait for another tab that is sending, or give up at once. */
  wait: boolean;
  onProgress?: (id: string, percent: number) => void;
  /** The server has the post; the record is already gone. */
  onSent?: (id: string, post: Post) => void;
  /** After every record that was sent or failed. */
  onSettled?: (id: string) => Promise<void> | void;
  runLocked?: RunLocked;
  isOnline?: () => boolean;
  timeoutMs?: number;
  /** Pauses before the 2nd, 3rd … attempt after a network error or a 5xx. */
  retryDelaysMs?: readonly number[];
}

const TIMEOUT_MS = 60_000;
const RETRY_DELAYS_MS = [1_000, 3_000];

/** Settles with the promise or with the abort, whichever is first: a call that ignores the signal cannot hang us. */
function orAborted<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const abort = () => reject(signal.reason);
    if (signal.aborted) abort();
    signal.addEventListener('abort', abort, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
  });
}

const pause = (ms: number, signal: AbortSignal) =>
  orAborted(new Promise<void>((resolve) => setTimeout(resolve, ms)), signal).catch(() => {});

/** No answer or a server fault may pass by itself. A refusal (4xx) will be the same next time. */
const isTemporary = (err: unknown) => err instanceof ApiError && (err.status === 0 || err.status >= 500);

type Outcome = { kind: 'sent'; post: Post } | { kind: 'failed'; error: string } | { kind: 'later' };

async function attempt(record: OutboxRecord, o: FlushOptions): Promise<Outcome> {
  const delays = o.retryDelaysMs ?? RETRY_DELAYS_MS;
  for (let tries = 0; ; tries += 1) {
    const timeout = AbortSignal.timeout(o.timeoutMs ?? TIMEOUT_MS);
    const signal = AbortSignal.any([o.signal, timeout]);
    try {
      const onProgress = (percent: number) => o.onProgress?.(record.clientRequestId, percent);
      onProgress(0);
      return { kind: 'sent', post: await orAborted(o.send(record, { signal, onProgress }), signal) };
    } catch (err) {
      if (o.signal.aborted) return { kind: 'later' };
      if (timeout.aborted) return { kind: 'failed', error: 'The server took too long to answer. Retry will not post it twice.' };
      if (isTemporary(err)) {
        if (!(o.isOnline ?? browserOnline)()) return { kind: 'later' };
        const delay = delays[tries];
        if (delay !== undefined) {
          await pause(delay, o.signal);
          if (o.signal.aborted) return { kind: 'later' };
          continue;
        }
      }
      return { kind: 'failed', error: err instanceof Error ? err.message : 'The post could not be sent.' };
    }
  }
}

const browserOnline = () => navigator.onLine;

/**
 * Sends the queued posts of one account, one at a time, oldest first. A lock shared by all tabs
 * keeps two of them from sending the same record in parallel. Resolves to false when `wait` is
 * off and another tab is busy.
 */
export function flushOutbox(options: FlushOptions): Promise<boolean> {
  const { store, uid, signal, runLocked = tabLock, isOnline = browserOnline } = options;
  return runLocked(`s3t-outbox:${uid}`, options.wait, async () => {
    while (!signal.aborted && isOnline()) {
      // Read again for every record: another tab may have sent or discarded some meanwhile.
      const record = (await store.list(uid)).find((r) => r.status === 'queued');
      if (!record) return;
      const id = record.clientRequestId;
      const outcome = await attempt(record, options);
      if (outcome.kind === 'later') return;
      if (outcome.kind === 'sent') {
        await store.remove(id);
        options.onSent?.(id, outcome.post);
      } else {
        await store.setStatus(id, 'failed', outcome.error);
      }
      await options.onSettled?.(id);
    }
  });
}
