import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Post, Reaction } from '../../types/post';
import { hasReacted, withReaction } from './feedReducer';
import type { PostPage } from './postsApi';
import { usePosts } from './usePosts';
import { useReactions } from './useReactions';

const post: Post = {
  _id: 'p1',
  authorUid: 'author',
  username: 'fan',
  caption: 'c',
  mediaUrl: 'https://cdn.example.com/p1.png',
  createdAt: '2026-12-01T09:00:00.000Z',
  likedBy: [],
  verifiedBy: [],
};
const fetchPage = async (): Promise<PostPage> => ({ items: [post], nextCursor: null });
const getToken = async () => 'token';

function setup(send: (t: string, id: string, r: Reaction, on: boolean) => Promise<Post>) {
  return renderHook(() => {
    const feed = usePosts({ fetchPage });
    const reactions = useReactions(feed.dispatch, getToken, 'me', send);
    return { feed, reactions };
  });
}

describe('withReaction / hasReacted', () => {
  it('adds and removes a uid without duplicates', () => {
    const on = withReaction(withReaction(post, 'verify', 'me', true), 'verify', 'me', true);
    expect(on.verifiedBy).toEqual(['me']);
    expect(hasReacted(on, 'verify', 'me')).toBe(true);
    expect(withReaction(on, 'verify', 'me', false).verifiedBy).toEqual([]);
    expect(hasReacted({ ...post, likedBy: undefined }, 'like', 'me')).toBe(false);
  });
});

describe('useReactions (optimistic toggle)', () => {
  it('flips immediately and keeps the server result', async () => {
    let resolve: (p: Post) => void = () => {};
    const send = vi.fn(() => new Promise<Post>((r) => (resolve = r)));
    const { result } = setup(send);
    await waitFor(() => expect(result.current.feed.phase).toBe('ready'));

    act(() => void result.current.reactions.toggle(result.current.feed.posts[0]!, 'verify'));
    expect(result.current.feed.posts[0]?.verifiedBy).toEqual(['me']);
    await waitFor(() => expect(send).toHaveBeenCalledWith('token', 'p1', 'verify', true));
    await act(async () => resolve({ ...post, verifiedBy: ['me', 'someone-else'] }));
    expect(result.current.feed.posts[0]?.verifiedBy).toEqual(['me', 'someone-else']);
  });

  it('rolls back and reports when the PATCH fails', async () => {
    const send = vi.fn(async () => Promise.reject(new Error('Saving your verification failed (HTTP 401)')));
    const { result } = setup(send);
    await waitFor(() => expect(result.current.feed.phase).toBe('ready'));
    await act(async () => result.current.reactions.toggle(result.current.feed.posts[0]!, 'verify'));
    expect(result.current.feed.posts[0]?.verifiedBy).toEqual([]);
    expect(result.current.reactions.error).toMatch(/HTTP 401/);
  });

  it('ignores a stale response that arrives after a newer toggle', async () => {
    const resolvers: ((p: Post) => void)[] = [];
    const send = vi.fn(() => new Promise<Post>((r) => resolvers.push(r)));
    const { result } = setup(send);
    await waitFor(() => expect(result.current.feed.phase).toBe('ready'));
    act(() => void result.current.reactions.toggle(result.current.feed.posts[0]!, 'like')); // on
    act(() => void result.current.reactions.toggle(result.current.feed.posts[0]!, 'like')); // off
    await waitFor(() => expect(resolvers).toHaveLength(2));
    await act(async () => resolvers[1]!({ ...post, likedBy: [] }));
    await act(async () => resolvers[0]!({ ...post, likedBy: ['me'] })); // late, stale
    expect(result.current.feed.posts[0]?.likedBy).toEqual([]);
  });
});
