import { act, renderHook, waitFor } from '@testing-library/react';
import { StrictMode } from 'react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../lib/http';
import type { Post } from '../../types/post';
import type { AuthUser } from '../auth';
import type { ComposerDraft } from '../feed/composerSchema';
import type { SendPost } from './flushOutbox';
import { newRecord, type OutboxRecord, type OutboxStore } from './outboxStore';
import { createLocalLock } from './tabLock';
import { useOutbox } from './useOutbox';

beforeAll(() => {
  URL.createObjectURL ??= () => `blob:http://localhost/${crypto.randomUUID()}`;
  URL.revokeObjectURL ??= () => {};
});

const draft: ComposerDraft = { caption: 'round 12', file: new File(['x'], 'e.png', { type: 'image/png' }) };
const postOf = (r: OutboxRecord): Post => ({
  _id: `srv-${r.clientRequestId}`,
  authorUid: r.uid,
  username: 'fan',
  caption: r.caption,
  mediaUrl: 'https://cdn.example.com/a.png',
  createdAt: r.createdAt,
  clientRequestId: r.clientRequestId,
});

/** The real store has its own tests; jsdom has no IndexedDB. */
function memoryStore(seed: OutboxRecord[] = []): OutboxStore & { rows: Map<string, OutboxRecord> } {
  const rows = new Map(seed.map((r) => [r.clientRequestId, r]));
  return {
    rows,
    add: async (r) => void rows.set(r.clientRequestId, r),
    list: async (uid) => [...rows.values()].filter((r) => r.uid === uid),
    setStatus: async (id, status, error) => {
      const row = rows.get(id);
      if (row) rows.set(id, { ...row, status, ...(error ? { error } : {}) });
    },
    remove: async (id) => void rows.delete(id),
  };
}

function setup({ send, store = memoryStore(), online = true }: { send: SendPost; store?: OutboxStore; online?: boolean }) {
  const net = { online };
  let listener: (u: AuthUser | null) => void = () => {};
  const client = {
    onChange: (l: typeof listener) => {
      listener = l;
      return () => {};
    },
  };
  const onSent = vi.fn();
  const flushOptions = { runLocked: createLocalLock(), isOnline: () => net.online, retryDelaysMs: [], timeoutMs: 2_000 };
  const hook = renderHook(() => useOutbox({ client, uid: 'u1', send, onSent, store, flushOptions }), { wrapper: StrictMode });
  return { ...hook, onSent, net, signOut: () => act(() => listener(null)) };
}

describe('useOutbox', () => {
  it('shows the post before it is even stored, then hands over the server post', async () => {
    const store = memoryStore();
    let stored!: () => void;
    store.add = (r) => new Promise((resolve) => (stored = () => resolve(void store.rows.set(r.clientRequestId, r))));
    const send = vi.fn<SendPost>(async (r) => postOf(r));
    const { result, onSent } = setup({ send, store });
    let done!: Promise<void>;
    await act(async () => void (done = result.current.submit(draft)));
    expect(result.current.queued.map((i) => i.record.caption)).toEqual(['round 12']);
    expect(send).not.toHaveBeenCalled();

    await act(async () => {
      stored();
      await done;
    });
    expect(onSent).toHaveBeenCalledTimes(1);
    expect(result.current.queued).toEqual([]);
    expect(store.rows.size).toBe(0);
  });

  it('takes the card back and reports it when the browser cannot store the post', async () => {
    const store = { ...memoryStore(), add: () => Promise.reject(new Error('QuotaExceededError')) };
    const send = vi.fn<SendPost>();
    const { result } = setup({ send, store });
    await act(async () => {
      await expect(result.current.submit(draft)).rejects.toThrow('could not save the post');
    });
    expect(result.current.queued).toEqual([]);
    expect(send).not.toHaveBeenCalled();
  });

  it('offline: stays queued, and the online event sends it once with the same id', async () => {
    const send = vi.fn<SendPost>(async (r) => postOf(r));
    const { result, net, onSent } = setup({ send, online: false });
    await act(() => result.current.submit(draft));
    const id = result.current.queued[0]?.record.clientRequestId;
    expect(id).toBeDefined();
    expect(result.current.sending).toBeNull();
    expect(send).not.toHaveBeenCalled();

    net.online = true;
    await act(async () => void window.dispatchEvent(new Event('online')));
    await waitFor(() => expect(result.current.queued).toEqual([]));
    expect(send.mock.calls.map(([r]) => r.clientRequestId)).toEqual([id]);
    expect(onSent).toHaveBeenCalledTimes(1);
  });

  it('page load: sends what an earlier visit left behind, but nothing of another account', async () => {
    const [mine, theirs] = [newRecord('u1', draft), newRecord('u2', draft)];
    const store = memoryStore([mine, theirs]);
    const send = vi.fn<SendPost>(async (r) => postOf(r));
    const { result, onSent } = setup({ send, store });
    await waitFor(() => expect(onSent).toHaveBeenCalled());
    expect(send.mock.calls.map(([r]) => r.uid)).toEqual(['u1']);
    expect([...store.rows.keys()]).toEqual([theirs.clientRequestId]);
    expect(result.current.queued).toEqual([]);
  });

  it('a refusal ends as a failure; Retry uses the same id, Discard removes the post', async () => {
    const send = vi.fn<SendPost>().mockRejectedValue(new ApiError(400, 'Caption is not allowed'));
    const store = memoryStore();
    const { result } = setup({ send, store });
    await act(() => result.current.submit(draft));
    const failed = result.current.failed[0]!.record;
    expect(failed.error).toBe('Caption is not allowed');
    expect(result.current.sending).toBeNull();

    await act(() => result.current.retry(failed.clientRequestId));
    expect(send.mock.calls.map(([r]) => r.clientRequestId)).toEqual([failed.clientRequestId, failed.clientRequestId]);
    await act(() => result.current.discard(failed.clientRequestId));
    expect(result.current.failed).toEqual([]);
    expect(store.rows.size).toBe(0);
  });

  it('claims the echo of a pending post only; the echo of a failed one clears the failure', async () => {
    const send = vi.fn<SendPost>().mockRejectedValue(new ApiError(400, 'No'));
    const { result, net } = setup({ send, online: false });
    await act(() => result.current.submit(draft));
    const mine = postOf(result.current.queued[0]!.record);
    expect(result.current.claimsEcho(mine)).toBe(true);
    expect(result.current.claimsEcho({ ...mine, clientRequestId: crypto.randomUUID() })).toBe(false);

    net.online = true;
    await act(async () => void window.dispatchEvent(new Event('online')));
    await waitFor(() => expect(result.current.failed).toHaveLength(1));
    let claimed = true;
    await act(async () => void (claimed = result.current.claimsEcho(mine)));
    expect(claimed).toBe(false);
    expect(result.current.failed).toEqual([]);
  });

  it('signing out stops the attempt and keeps the post for the next sign-in', async () => {
    let signal: AbortSignal | undefined;
    const send = vi.fn<SendPost>((_r, ctx) => {
      signal = ctx.signal;
      return new Promise(() => {});
    });
    const store = memoryStore();
    const { result, onSent, signOut } = setup({ send, store });
    let done!: Promise<void>;
    await act(async () => void (done = result.current.submit(draft)));
    await waitFor(() => expect(send).toHaveBeenCalled());
    signOut();
    await act(() => done);
    expect(signal?.aborted).toBe(true);
    expect(onSent).not.toHaveBeenCalled();
    expect([...store.rows.values()].map((r) => r.status)).toEqual(['queued']);
  });
});
