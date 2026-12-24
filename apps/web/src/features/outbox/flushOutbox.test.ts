// @vitest-environment node
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../lib/http';
import type { Post } from '../../types/post';
import { flushOutbox, type FlushOptions, type SendPost } from './flushOutbox';
import { indexedDbOutbox as store, newRecord, type OutboxRecord } from './outboxStore';
import { createLocalLock } from './tabLock';

const postOf = (r: OutboxRecord): Post => ({
  _id: `srv-${r.clientRequestId}`,
  authorUid: r.uid,
  username: 'fan',
  caption: r.caption,
  mediaUrl: 'https://cdn.example.com/a.png',
  createdAt: r.createdAt,
  clientRequestId: r.clientRequestId,
});
let tick = 0;
async function queue(caption = 'round 12', uid = 'u1'): Promise<OutboxRecord> {
  const file = new File(['x'], 'e.png', { type: 'image/png' });
  const record = { ...newRecord(uid, { caption, file }), createdAt: new Date(Date.UTC(2026, 11, 25) + tick++).toISOString() };
  await store.add(record);
  return record;
}
const options = (send: SendPost, over: Partial<FlushOptions> = {}): FlushOptions => ({
  store,
  uid: 'u1',
  send,
  signal: new AbortController().signal,
  wait: true,
  runLocked: createLocalLock(),
  isOnline: () => true,
  retryDelaysMs: [1, 1],
  ...over,
});
const ok = () => vi.fn<SendPost>(async (r) => postOf(r));

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
});

describe('flushOutbox', () => {
  it('sends only the records of the given account, oldest first and never two at once', async () => {
    const [a, b] = [await queue('a'), await queue('b')];
    await queue('not mine', 'u2');
    let active = 0;
    const send = vi.fn<SendPost>(async (r) => {
      expect(++active).toBe(1);
      await new Promise((resolve) => setTimeout(resolve, 5));
      active -= 1;
      return postOf(r);
    });
    const onSent = vi.fn();
    await flushOutbox(options(send, { onSent }));
    expect(send.mock.calls.map(([r]) => r.caption)).toEqual(['a', 'b']);
    expect(onSent.mock.calls.map(([id]) => id)).toEqual([a.clientRequestId, b.clientRequestId]);
    expect(await store.list('u1')).toEqual([]);
    expect(await store.list('u2')).toHaveLength(1);
  });

  it('two tabs flushing together send a record once', async () => {
    await queue();
    const send = ok();
    const runLocked = createLocalLock();
    await Promise.all([flushOutbox(options(send, { runLocked })), flushOutbox(options(send, { runLocked }))]);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('does not wait for a busy tab when asked not to', async () => {
    await queue();
    const runLocked = createLocalLock();
    let finish!: () => void;
    const busy = runLocked('s3t-outbox:u1', true, () => new Promise((resolve) => (finish = resolve)));
    const send = ok();
    expect(await flushOutbox(options(send, { runLocked, wait: false }))).toBe(false);
    expect(send).not.toHaveBeenCalled();
    finish();
    await busy;
    expect(await flushOutbox(options(send, { runLocked, wait: false }))).toBe(true);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it.each([0, 500, 503])('retries status %i with the same id until it works', async (status) => {
    const { clientRequestId } = await queue();
    const send = ok().mockRejectedValueOnce(new ApiError(status, 'x')).mockRejectedValueOnce(new ApiError(status, 'x'));
    await flushOutbox(options(send));
    expect(send.mock.calls.map(([r]) => r.clientRequestId)).toEqual([clientRequestId, clientRequestId, clientRequestId]);
    expect(await store.list('u1')).toEqual([]);
  });

  it('gives up after the last retry with a clear failure', async () => {
    await queue();
    const send = vi.fn<SendPost>().mockRejectedValue(new ApiError(503, 'Storage unavailable'));
    await flushOutbox(options(send));
    expect(send).toHaveBeenCalledTimes(3);
    expect(await store.list('u1')).toMatchObject([{ status: 'failed', error: 'Storage unavailable' }]);
  });

  it.each([400, 401, 409, 413, 429])('does not retry status %i, and goes on with the next record', async (status) => {
    await queue('refused');
    await queue('fine');
    const send = ok().mockRejectedValueOnce(new ApiError(status, 'No'));
    await flushOutbox(options(send));
    expect(send).toHaveBeenCalledTimes(2);
    expect(await store.list('u1')).toMatchObject([{ caption: 'refused', status: 'failed', error: 'No' }]);
  });

  it('a failed record is not sent again by itself', async () => {
    const r = await queue();
    await store.setStatus(r.clientRequestId, 'failed', 'No');
    const send = ok();
    await flushOutbox(options(send));
    expect(send).not.toHaveBeenCalled();
  });

  it('a call that never answers ends as a failure, even if it ignores the signal', async () => {
    await queue();
    await flushOutbox(options(() => new Promise(() => {}), { timeoutMs: 20 }));
    expect(await store.list('u1')).toMatchObject([{ status: 'failed', error: expect.stringContaining('took too long') }]);
  });

  it('stays queued without a connection, also when it drops during the attempt', async () => {
    await queue();
    const send = ok();
    await flushOutbox(options(send, { isOnline: () => false }));
    expect(send).not.toHaveBeenCalled();

    let online = true;
    send.mockImplementation(async () => {
      online = false;
      throw new ApiError(0, 'gone');
    });
    await flushOutbox(options(send, { isOnline: () => online }));
    expect(send).toHaveBeenCalledTimes(1);
    expect(await store.list('u1')).toMatchObject([{ status: 'queued' }]);
  });

  it('stops at once when the account changes and keeps everything queued', async () => {
    await queue('a');
    await queue('b');
    const session = new AbortController();
    const send = vi.fn<SendPost>(() => {
      session.abort();
      return new Promise(() => {});
    });
    await flushOutbox(options(send, { signal: session.signal }));
    expect(send).toHaveBeenCalledTimes(1);
    expect((await store.list('u1')).map((r) => r.status)).toEqual(['queued', 'queued']);
  });
});
