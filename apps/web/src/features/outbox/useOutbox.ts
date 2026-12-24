import { startTransition, useCallback, useEffect, useEffectEvent, useMemo, useOptimistic, useRef, useState } from 'react';
import { z } from 'zod';
import { PostSchema, type Post } from '../../types/post';
import type { AuthClient } from '../auth';
import type { ComposerDraft } from '../feed/composerSchema';
import { flushOutbox, type FlushOptions, type SendPost } from './flushOutbox';
import { indexedDbOutbox, newRecord, type OutboxRecord, type OutboxStore } from './outboxStore';

export interface OutboxItem {
  record: OutboxRecord;
  /** Object URL of the image, for the card. */
  preview: string;
}

interface UseOutboxOptions {
  client: Pick<AuthClient, 'onChange'>;
  uid: string;
  send: SendPost;
  /** The server has this post (sent from this tab or from another one). */
  onSent: (post: Post) => void;
  store?: OutboxStore;
  flushOptions?: Partial<Pick<FlushOptions, 'runLocked' | 'isOnline' | 'timeoutMs' | 'retryDelaysMs'>>;
}

/** Other tabs of this browser: "the queue of this account changed", with the post when one was sent. */
const TabMessage = z.object({ uid: z.string(), post: PostSchema.optional() });
const CHANNEL = 's3t-outbox';

/**
 * Posts that are on their way. A new one is on screen at once (`useOptimistic`), is written to
 * IndexedDB before anything is sent, and leaves the queue only when the server has it or the
 * person discards it. The queue is flushed on page load, on `online` and after every submit.
 */
export function useOutbox({ client, uid, send, onSent, store = indexedDbOutbox, flushOptions }: UseOutboxOptions) {
  const [items, setItems] = useState<OutboxItem[]>([]);
  const [sending, setSending] = useState<{ id: string; progress: number } | null>(null);
  const [shown, addOptimistic] = useOptimistic(items, (current, added: OutboxItem) =>
    current.some((i) => i.record.clientRequestId === added.record.clientRequestId) ? current : [added, ...current],
  );
  /** What this tab knows about each record. Read by event handlers, never while rendering. */
  const known = useRef(new Map<string, OutboxItem>());
  const session = useRef<AbortSignal | null>(null);
  const channel = useRef<BroadcastChannel | null>(null);
  const reads = useRef(0);
  const latest = useRef({ send, onSent, flushOptions });
  useEffect(() => {
    latest.current = { send, onSent, flushOptions };
  });

  const remember = useCallback((record: OutboxRecord): OutboxItem => {
    const id = record.clientRequestId;
    const item = { record, preview: known.current.get(id)?.preview ?? URL.createObjectURL(record.image) };
    known.current.set(id, item);
    return item;
  }, []);

  const refresh = useCallback(async () => {
    const read = (reads.current += 1);
    const signal = session.current;
    const records = await store.list(uid);
    // A newer read is on its way, or the account changed.
    if (read !== reads.current || signal?.aborted) return;
    const ids = new Set(records.map((r) => r.clientRequestId));
    for (const [id, { preview }] of known.current) {
      if (ids.has(id)) continue;
      URL.revokeObjectURL(preview);
      known.current.delete(id);
    }
    setItems(records.map(remember).reverse());
  }, [store, uid, remember]);

  const tellOtherTabs = useCallback((post?: Post) => channel.current?.postMessage({ uid, ...(post ? { post } : {}) }), [uid]);

  const flush = useCallback(
    async (wait: boolean): Promise<boolean> => {
      const signal = session.current;
      if (!signal || signal.aborted) return true;
      const ran = await flushOutbox({
        ...latest.current.flushOptions,
        store,
        uid,
        signal,
        wait,
        send: (record, ctx) => latest.current.send(record, ctx),
        onProgress: (id, progress) => {
          if (!signal.aborted) setSending({ id, progress });
        },
        onSent: (_id, post) => {
          if (!signal.aborted) latest.current.onSent(post);
          tellOtherTabs(post);
        },
        onSettled: async () => {
          await refresh();
          tellOtherTabs();
        },
      });
      // When it did not run, another flush is busy and still reports its progress.
      if (ran && !signal.aborted) setSending(null);
      return ran;
    },
    [store, uid, refresh, tellOtherTabs],
  );

  const receive = useEffectEvent((raw: unknown) => {
    const message = TabMessage.safeParse(raw);
    if (!message.success || message.data.uid !== uid) return;
    if (message.data.post) onSent(message.data.post);
    void refresh();
  });

  useEffect(() => {
    const ctrl = new AbortController();
    const items = known.current;
    session.current = ctrl.signal;
    // Directly from the auth client, so a sign-out stops the queue before React renders again.
    const unsubscribe = client.onChange((user) => {
      if (user?.uid !== uid) ctrl.abort();
    });
    const tabs = 'BroadcastChannel' in globalThis ? new BroadcastChannel(CHANNEL) : null;
    channel.current = tabs;
    if (tabs) tabs.onmessage = (e: MessageEvent<unknown>) => receive(e.data);
    // A failing database leaves the queue as it is; the next `online` or page load tries again.
    const sync = () => void flush(true).catch(() => {});
    window.addEventListener('online', sync);
    refresh().then(sync, () => {
      // No IndexedDB here: nothing is queued, and submit() reports the problem.
    });
    return () => {
      ctrl.abort();
      unsubscribe();
      window.removeEventListener('online', sync);
      tabs?.close();
      channel.current = null;
      items.forEach(({ preview }) => URL.revokeObjectURL(preview));
      items.clear();
    };
  }, [client, uid, flush, refresh]);

  /** Resolves when the first attempt has ended (sent, failed or waiting for a connection). */
  const submit = useCallback(
    async (draft: ComposerDraft) => {
      const record = newRecord(uid, draft);
      const item = remember(record);
      // The transition ends once the record is stored: a pending one would also hold back
      // navigation, so the upload itself runs outside, on state that came from the database.
      await new Promise<void>((resolve, reject) => {
        startTransition(async () => {
          addOptimistic(item);
          try {
            await store.add(record);
            await refresh();
            resolve();
          } catch {
            known.current.delete(record.clientRequestId);
            URL.revokeObjectURL(item.preview);
            reject(new Error('This browser could not save the post, so it was not sent. Check the free space and the privacy settings.'));
          }
        });
      });
      tellOtherTabs();
      // Another tab is sending: this post waits in the queue instead of keeping the form busy.
      if (!(await flush(false))) void flush(true).catch(() => {});
    },
    [uid, store, remember, refresh, flush, addOptimistic, tellOtherTabs],
  );

  /** The same record, so the same clientRequestId. */
  const retry = useCallback(
    async (id: string) => {
      await store.setStatus(id, 'queued');
      await refresh();
      tellOtherTabs();
      await flush(true);
    },
    [store, refresh, flush, tellOtherTabs],
  );

  const discard = useCallback(
    async (id: string) => {
      await store.remove(id);
      await refresh();
      tellOtherTabs();
    },
    [store, refresh, tellOtherTabs],
  );

  /**
   * True when a realtime echo belongs to a post that is still pending here and must be dropped: our own
   * answer brings that post. An echo of a post that failed here proves it was stored, so the failure goes.
   */
  const claimsEcho = useCallback(
    (post: Post): boolean => {
      const id = post.clientRequestId;
      const mine = id ? known.current.get(id) : undefined;
      if (!id || !mine) return false;
      if (mine.record.status === 'queued') return true;
      void discard(id);
      return false;
    },
    [discard],
  );

  return useMemo(
    () => ({
      queued: shown.filter((i) => i.record.status === 'queued'),
      failed: shown.filter((i) => i.record.status === 'failed'),
      sending,
      submit,
      retry,
      discard,
      claimsEcho,
    }),
    [shown, sending, submit, retry, discard, claimsEcho],
  );
}
