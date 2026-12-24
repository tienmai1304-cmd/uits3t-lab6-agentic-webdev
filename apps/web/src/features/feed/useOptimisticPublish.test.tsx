import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { Post } from '../../types/post';
import type { ComposerDraft } from './composerSchema';
import type { PostPage } from './postsApi';
import { useOptimisticPublish, type Publish } from './useOptimisticPublish';
import { usePosts } from './usePosts';

beforeAll(() => {
  URL.createObjectURL ??= () => 'blob:http://localhost/preview';
  URL.revokeObjectURL ??= () => {};
});

const emptyPage = async (): Promise<PostPage> => ({ items: [], nextCursor: null });
const draft: ComposerDraft = { caption: 'evidence', file: new File(['x'], 'e.png', { type: 'image/png' }) };
const serverPost: Post = {
  _id: 'srv-1',
  authorUid: 'u1',
  username: 'fan',
  caption: 'evidence',
  mediaUrl: 'https://cdn.example.com/e.png',
  createdAt: '2026-12-01T09:00:00.000Z',
};

function setup(publish: Publish) {
  return renderHook(() => {
    const feed = usePosts({ fetchPage: emptyPage });
    const actions = useOptimisticPublish(feed.dispatch, publish, { uid: 'u1', username: 'fan' });
    return { ...feed, ...actions };
  });
}

describe('useOptimisticPublish', () => {
  it('shows the post immediately, then swaps in the server post', async () => {
    let resolve: (p: Post) => void = () => {};
    const publish = vi.fn<Publish>((_d, hooks) => {
      hooks.onProgress?.(50);
      return new Promise((r) => (resolve = r));
    });
    const { result } = setup(publish);
    await waitFor(() => expect(result.current.phase).toBe('ready'));

    act(() => result.current.submit(draft));
    const temp = result.current.view.posts[0];
    expect(temp?._id).toMatch(/^temp-/);
    expect(result.current.view.pending.get(temp!._id)).toBe(50);

    await act(async () => resolve(serverPost));
    expect(result.current.view.posts.map((p) => p._id)).toEqual(['srv-1']);
  });

  it('rolls back on failure and Retry publishes the same draft again', async () => {
    const publish = vi
      .fn<Publish>()
      .mockRejectedValueOnce(new Error('Sign failed: HTTP 500'))
      .mockResolvedValueOnce(serverPost);
    const { result } = setup(publish);
    await waitFor(() => expect(result.current.phase).toBe('ready'));

    await act(async () => result.current.submit(draft));
    expect(result.current.view.posts).toEqual([]);
    const failed = result.current.view.failed[0];
    expect(failed?.error).toBe('Sign failed: HTTP 500');

    await act(async () => result.current.retry(failed!));
    expect(publish).toHaveBeenCalledTimes(2);
    expect(publish.mock.calls[1]?.[0]).toBe(draft);
    expect(publish.mock.calls[0]?.[2]).toMatch(/^[0-9a-f-]{36}$/);
    expect(publish.mock.calls[1]?.[2]).toBe(publish.mock.calls[0]?.[2]);
    expect(result.current.view.failed).toEqual([]);
    expect(result.current.view.posts.map((p) => p._id)).toEqual(['srv-1']);
  });

  it('gives every submit its own request id', async () => {
    const publish = vi.fn<Publish>(async () => serverPost);
    const { result } = setup(publish);
    await waitFor(() => expect(result.current.phase).toBe('ready'));
    await act(async () => result.current.submit(draft));
    await act(async () => result.current.submit(draft));
    expect(new Set(publish.mock.calls.map((c) => c[2])).size).toBe(2);
  });

  it('aborts in-flight uploads on unmount', async () => {
    let signal: AbortSignal | undefined;
    const publish = vi.fn<Publish>((_d, hooks) => {
      signal = hooks.signal;
      return new Promise(() => {});
    });
    const { result, unmount } = setup(publish);
    await waitFor(() => expect(result.current.phase).toBe('ready'));
    act(() => result.current.submit(draft));
    unmount();
    expect(signal?.aborted).toBe(true);
  });
});
