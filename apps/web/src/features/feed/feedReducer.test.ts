import { describe, expect, it } from 'vitest';
import type { Post } from '../../types/post';
import type { ComposerDraft } from './composerSchema';
import { feedReducer, initialFeedState, selectFeedView, type FeedAction, type FeedState } from './feedReducer';

const post = (id: string, extra: Partial<Post> = {}): Post => ({
  _id: id,
  authorUid: 'u1',
  username: 'fan',
  caption: `caption ${id}`,
  mediaUrl: `https://cdn.example.com/${id}.png`,
  createdAt: '2026-12-01T09:00:00.000Z',
  ...extra,
});
const draft: ComposerDraft = { caption: 'new evidence', file: new File(['x'], 'e.png', { type: 'image/png' }) };
const BUCKET_URL = 'https://cdn.example.com/evidence/u1/new.png';

const run = (...actions: FeedAction[]) => actions.reduce(feedReducer, initialFeedState);
const loaded = (...posts: Post[]): FeedAction => ({ type: 'loaded', page: { items: posts, nextCursor: null }, append: false });
const add = (tempId = 'temp-1'): FeedAction => ({
  type: 'optimisticAdded',
  tempId,
  post: post(tempId, { mediaUrl: 'blob:http://localhost/preview', caption: draft.caption }),
  draft,
});
const ids = (s: FeedState) => selectFeedView(s).posts.map((p) => p._id);

describe('feedReducer: optimistic insert', () => {
  it('add: shows the temporary post on top as pending with 0% progress', () => {
    const s = run(loaded(post('a')), add());
    expect(ids(s)).toEqual(['temp-1', 'a']);
    expect(selectFeedView(s).pending.get('temp-1')).toBe(0);
  });

  it('tracks upload progress for the pending card', () => {
    const s = run(add(), { type: 'optimisticProgress', tempId: 'temp-1', progress: 64 });
    expect(selectFeedView(s).pending.get('temp-1')).toBe(64);
  });

  it('confirm: replaces the temporary id with the server post', () => {
    const s = run(loaded(post('a')), add(), { type: 'optimisticConfirmed', tempId: 'temp-1', post: post('srv-1') });
    expect(ids(s)).toEqual(['srv-1', 'a']);
    expect(s.optimistic).toEqual([]);
    expect(selectFeedView(s).pending.size).toBe(0);
  });

  it('fail: rolls the post back out of the feed and lists it for the error banner', () => {
    const s = run(loaded(post('a')), add(), { type: 'optimisticFailed', tempId: 'temp-1', error: 'Sign failed: HTTP 500' });
    const view = selectFeedView(s);
    expect(view.posts.map((p) => p._id)).toEqual(['a']);
    expect(view.failed).toHaveLength(1);
    expect(view.failed[0]).toMatchObject({ tempId: 'temp-1', error: 'Sign failed: HTTP 500', draft });
  });

  it('retry: puts the failed draft back as pending and clears the error', () => {
    const s = run(
      add(),
      { type: 'optimisticProgress', tempId: 'temp-1', progress: 80 },
      { type: 'optimisticFailed', tempId: 'temp-1', error: 'Network error during upload' },
      { type: 'optimisticRetried', tempId: 'temp-1' },
    );
    const view = selectFeedView(s);
    expect(view.failed).toEqual([]);
    expect(view.posts.map((p) => p._id)).toEqual(['temp-1']);
    expect(view.pending.get('temp-1')).toBe(0);
    expect(s.optimistic[0]?.error).toBeUndefined();
  });

  it('retry then confirm ends with exactly one server post', () => {
    const s = run(
      add(),
      { type: 'optimisticFailed', tempId: 'temp-1', error: 'x' },
      { type: 'optimisticRetried', tempId: 'temp-1' },
      { type: 'optimisticConfirmed', tempId: 'temp-1', post: post('srv-1') },
    );
    expect(ids(s)).toEqual(['srv-1']);
  });

  it('dismiss: removes a failed entry entirely', () => {
    const s = run(add(), { type: 'optimisticFailed', tempId: 'temp-1', error: 'x' }, { type: 'optimisticDismissed', tempId: 'temp-1' });
    expect(s.optimistic).toEqual([]);
  });

  it('ignores actions for unknown temporary ids and duplicate adds', () => {
    const s = run(add());
    expect(feedReducer(s, { type: 'optimisticProgress', tempId: 'nope', progress: 10 })).toBe(s);
    expect(feedReducer(s, add())).toBe(s);
  });
});

describe('feedReducer: dedupe against the Pusher echo', () => {
  const echo = post('srv-1', { mediaUrl: BUCKET_URL });

  it('echo after confirm is ignored (same _id) and returns the same state', () => {
    const s = run(add(), { type: 'optimisticConfirmed', tempId: 'temp-1', post: echo });
    expect(feedReducer(s, { type: 'remoteInserted', post: echo })).toBe(s);
    expect(ids(s)).toEqual(['srv-1']);
  });

  it('echo before confirm takes over the pending entry (matched by signed bucket URL); late confirm adds nothing', () => {
    let s = run(add(), { type: 'optimisticSigned', tempId: 'temp-1', mediaUrl: BUCKET_URL }, { type: 'remoteInserted', post: echo });
    expect(ids(s)).toEqual(['srv-1']);
    expect(s.optimistic).toEqual([]);
    s = feedReducer(s, { type: 'optimisticConfirmed', tempId: 'temp-1', post: echo });
    expect(ids(s)).toEqual(['srv-1']);
  });

  it('a hidden post leaves the feed, an unknown id changes nothing', () => {
    const s = run(loaded(post('a'), post('b')));
    expect(ids(feedReducer(s, { type: 'remoteHidden', id: 'a' }))).toEqual(['b']);
    expect(feedReducer(s, { type: 'remoteHidden', id: 'x' })).toBe(s);
  });

  describe('by clientRequestId', () => {
    const id = '7f1c1d52-6c5e-4a8e-9a53-0f3f5b7d2a10';
    const tagged = post('srv-1', { mediaUrl: BUCKET_URL, clientRequestId: id });
    const addTagged: FeedAction = { ...(add() as Extract<FeedAction, { type: 'optimisticAdded' }>), clientRequestId: id };

    it('drops an echo that beats our answer: the card stays pending and the answer replaces it once', () => {
      const waiting = run(addTagged);
      expect(feedReducer(waiting, { type: 'remoteInserted', post: tagged })).toBe(waiting);
      expect(ids(feedReducer(waiting, { type: 'optimisticConfirmed', tempId: 'temp-1', post: tagged }))).toEqual(['srv-1']);
    });

    it('drops an echo that comes after our answer', () => {
      const s = run(addTagged, { type: 'optimisticConfirmed', tempId: 'temp-1', post: tagged });
      expect(feedReducer(s, { type: 'remoteInserted', post: tagged })).toBe(s);
    });

    it('an echo for a post that failed here proves it was stored, so the failure goes away', () => {
      const s = run(addTagged, { type: 'optimisticFailed', tempId: 'temp-1', error: 'timeout' }, { type: 'remoteInserted', post: tagged });
      expect(ids(s)).toEqual(['srv-1']);
      expect(selectFeedView(s).failed).toEqual([]);
    });
  });

  it("someone else's post is prepended while mine stays pending", () => {
    const s = run(loaded(post('a')), add(), { type: 'optimisticSigned', tempId: 'temp-1', mediaUrl: BUCKET_URL }, {
      type: 'remoteInserted',
      post: post('other', { authorUid: 'u2' }),
    });
    expect(ids(s)).toEqual(['temp-1', 'other', 'a']);
  });

  it('a first page that was read before my post was stored does not remove it', () => {
    const s = run({ type: 'remoteInserted', post: post('mine') }, { type: 'loaded', page: { items: [post('a')], nextCursor: null }, append: false });
    expect(ids(s)).toEqual(['mine', 'a']);
  });

  it('a page loaded later does not duplicate a post that arrived over realtime', () => {
    const s = run(loaded(post('a')), { type: 'remoteInserted', post: post('b') }, {
      type: 'loaded',
      page: { items: [post('b'), post('c')], nextCursor: null },
      append: true,
    });
    expect(ids(s)).toEqual(['b', 'a', 'c']);
  });
});
