import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Post } from '../../types/post';
import { fetchPostsPage, type FetchPageOptions, type PostPage } from './postsApi';
import { usePosts } from './usePosts';

const post = (id: string): Post => ({
  _id: id,
  authorUid: 'u1',
  username: 'fan',
  caption: `caption ${id}`,
  mediaUrl: `https://cdn.example.com/${id}.png`,
  createdAt: '2026-12-01T09:00:00.000Z',
});

afterEach(() => vi.unstubAllGlobals());

describe('usePosts', () => {
  it('loads the first page and follows nextCursor with loadMore()', async () => {
    const fetchPage = vi.fn(async ({ cursor }: FetchPageOptions): Promise<PostPage> =>
      cursor ? { items: [post('c'), post('b')], nextCursor: null } : { items: [post('a'), post('b')], nextCursor: 'CUR' },
    );
    const { result } = renderHook(() => usePosts({ fetchPage }));
    await waitFor(() => expect(result.current.phase).toBe('ready'));
    expect(result.current.posts.map((p) => p._id)).toEqual(['a', 'b']);
    expect(result.current.hasMore).toBe(true);

    await act(() => result.current.loadMore());
    expect(fetchPage).toHaveBeenLastCalledWith(expect.objectContaining({ cursor: 'CUR' }));
    // 'b' was already on screen → not duplicated.
    expect(result.current.posts.map((p) => p._id)).toEqual(['a', 'b', 'c']);
    expect(result.current.hasMore).toBe(false);
  });

  it('aborts the in-flight request on unmount', async () => {
    let signal: AbortSignal | undefined;
    const fetchPage = vi.fn((opts: FetchPageOptions) => {
      signal = opts.signal;
      return new Promise<PostPage>(() => {});
    });
    const { unmount } = renderHook(() => usePosts({ fetchPage }));
    expect(signal?.aborted).toBe(false);
    unmount();
    expect(signal?.aborted).toBe(true);
  });

  it('surfaces a load error', async () => {
    const fetchPage = vi.fn(async () => {
      throw new Error('Loading the feed failed (HTTP 500)');
    });
    const { result } = renderHook(() => usePosts({ fetchPage }));
    await waitFor(() => expect(result.current.phase).toBe('error'));
    expect(result.current.error).toMatch(/HTTP 500/);
  });
});

describe('fetchPostsPage', () => {
  it('Zod-parses the response and rejects payloads that break the Post contract', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ items: [{ _id: 'x', caption: 42 }], nextCursor: null }))),
    );
    await expect(fetchPostsPage({})).rejects.toThrow(/did not match/);
  });

  it('passes cursor and limit as query parameters', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ items: [post('a')], nextCursor: null })));
    vi.stubGlobal('fetch', fetchMock);
    const page = await fetchPostsPage({ cursor: 'abc', limit: 5 });
    expect(page.items[0]?._id).toBe('a');
    expect(fetchMock).toHaveBeenCalledWith('/api/v2/posts?cursor=abc&limit=5', {});
  });
});
