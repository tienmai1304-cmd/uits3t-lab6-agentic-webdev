import { EventEmitter } from 'node:events';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPusherPublisher } from '../realtime/publisher.js';
import { broadcastPostChanges, type PostFeed, type TokenStore } from './changeStream.js';

class FakeFeed extends EventEmitter {
  close = vi.fn(async () => undefined);
}
const visible = { _id: 'p1', authorUid: 'u1', username: 'fan', caption: 'hi', mediaUrl: 'https://cdn.example.com/x.png' };
const doc = { ...visible, createdAt: new Date(0), hidden: false, __v: 0 };
const inserted = (token: string, id = 'p1') => ({ _id: token, operationType: 'insert', documentKey: { _id: id }, fullDocument: { ...doc, _id: id } });
const hid = (token: string, fullDocument: unknown) => ({ _id: token, operationType: 'update', documentKey: { _id: 'p1' }, fullDocument });

async function setup(saved: unknown = null, trigger = vi.fn(async (..._args: unknown[]) => ({}))) {
  const feeds: FakeFeed[] = [];
  const opened: unknown[] = [];
  const tokens = { load: vi.fn(async () => saved), save: vi.fn(async () => {}), clear: vi.fn(async () => {}) } satisfies TokenStore;
  const broadcast = await broadcastPostChanges(createPusherPublisher({ trigger }), tokens, (resumeAfter) => {
    opened.push(resumeAfter);
    feeds.push(new FakeFeed());
    return feeds.at(-1) as unknown as PostFeed;
  });
  return { feeds, opened, tokens, trigger, broadcast };
}
let log: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  log = vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe('post change stream', () => {
  it('publishes a new post in the shape of the public API, then saves the token', async () => {
    const { feeds, tokens, trigger, broadcast } = await setup();
    feeds[0]!.emit('change', inserted('t1'));
    await broadcast.close();
    expect(trigger).toHaveBeenCalledWith('posts', 'post.created', { ...visible, createdAt: '1970-01-01T00:00:00.000Z', likedBy: [], verifiedBy: [] });
    expect(tokens.save).toHaveBeenCalledWith('t1');
    expect(trigger.mock.invocationCallOrder[0]).toBeLessThan(tokens.save.mock.invocationCallOrder[0]!);
  });

  it('publishes only the id of a hidden post, and nothing when it was restored since', async () => {
    const { feeds, tokens, trigger, broadcast } = await setup();
    feeds[0]!.emit('change', hid('t1', { ...doc, hidden: true }));
    feeds[0]!.emit('change', hid('t2', { ...doc, hidden: false }));
    feeds[0]!.emit('change', hid('t3', null));
    await broadcast.close();
    expect(trigger.mock.calls).toEqual([
      ['posts', 'post.hidden', { _id: 'p1' }],
      ['posts', 'post.hidden', { _id: 'p1' }],
    ]);
    expect(tokens.save).toHaveBeenLastCalledWith('t3');
  });

  it('keeps the order of events when publishing is slow', async () => {
    const seen: unknown[] = [];
    const trigger = vi.fn(async (_c: unknown, _e: unknown, data: unknown) => {
      await new Promise((r) => setTimeout(r, seen.length === 0 ? 20 : 0));
      seen.push((data as { _id: string })._id);
      return {};
    });
    const { feeds, broadcast } = await setup(null, trigger as never);
    feeds[0]!.emit('change', inserted('t1', 'a'));
    feeds[0]!.emit('change', inserted('t2', 'b'));
    await broadcast.close();
    expect(seen).toEqual(['a', 'b']);
  });

  it('continues after the saved token', async () => {
    expect((await setup({ _data: 'x' })).opened).toEqual([{ _data: 'x' }]);
  });

  it('is active only once the stream is open, and no longer after an error', async () => {
    const { feeds, broadcast, opened } = await setup();
    expect(broadcast.active()).toBe(false);
    feeds[0]!.emit('resumeTokenChanged');
    expect(broadcast.active()).toBe(true);
    feeds[0]!.emit('error', new Error('not a replica set'));
    expect(broadcast.active()).toBe(false);
    expect(opened).toHaveLength(1);
  });

  it.each([260, 286, 9, 50796])('drops a token MongoDB cannot use (code %i) and starts again once', async (code) => {
    const { feeds, tokens, opened, broadcast } = await setup('old');
    const lost = Object.assign(new Error('resume point not found'), { code });
    feeds[0]!.emit('error', lost);
    await vi.waitFor(() => expect(feeds).toHaveLength(2));
    expect(opened).toEqual(['old', null]);
    expect(tokens.clear).toHaveBeenCalledOnce();
    feeds[1]!.emit('resumeTokenChanged');
    expect(broadcast.active()).toBe(true);
    feeds[1]!.emit('error', lost);
    await broadcast.close();
    expect(feeds).toHaveLength(2);
  });

  it('goes on when a token cannot be saved', async () => {
    const { feeds, tokens, trigger, broadcast } = await setup();
    tokens.save.mockRejectedValueOnce(new Error('no primary'));
    feeds[0]!.emit('change', inserted('t1', 'a'));
    feeds[0]!.emit('change', inserted('t2', 'b'));
    await broadcast.close();
    expect(trigger).toHaveBeenCalledTimes(2);
    expect(log).toHaveBeenCalledOnce();
  });
});
