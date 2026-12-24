import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Post } from '../../types/post';
import type { RealtimeClient } from '../realtime';
import { usePusherDelta, useRealtimePosts } from './usePusherDelta';

function fakeRealtime() {
  let handler: ((d: unknown) => void) | undefined;
  const channel = { bind: vi.fn((_e: string, cb: (d: unknown) => void) => (handler = cb)), unbind_all: vi.fn() };
  const client: RealtimeClient = { subscribe: vi.fn(() => channel), unsubscribe: vi.fn(), disconnect: vi.fn() };
  return { client, channel, push: (d: unknown) => handler?.(d) };
}

const doc = (id: string): Post => ({
  _id: id,
  authorUid: 'u',
  username: 'mod',
  caption: 'evidence',
  mediaUrl: 'https://cdn.example.com/x.webp',
  createdAt: '2026-12-01T10:00:00.000Z',
});

describe('useRealtimePosts', () => {
  it('reports new and hidden posts over one connection, and ignores a malformed id', () => {
    const handlers = new Map<string, (d: unknown) => void>();
    const channel = { bind: (e: string, cb: (d: unknown) => void) => void handlers.set(e, cb), unbind_all: vi.fn() };
    const factory = vi.fn((): RealtimeClient => ({ subscribe: () => channel, unsubscribe: vi.fn(), disconnect: vi.fn() }));
    const [onPost, onHidden, onReject] = [vi.fn(), vi.fn(), vi.fn()];
    renderHook(() => useRealtimePosts({ event: 'post.created', hiddenEvent: 'post.hidden', factory, onPost, onHidden, onReject }));
    handlers.get('post.created')!(doc('a'));
    handlers.get('post.hidden')!({ _id: 'a' });
    handlers.get('post.hidden')!({ id: 'a' });
    expect(onPost).toHaveBeenCalledWith(doc('a'));
    expect(onHidden.mock.calls).toEqual([['a']]);
    expect(onReject).toHaveBeenCalledOnce();
    expect(factory).toHaveBeenCalledOnce();
  });
});

describe('usePusherDelta', () => {
  it('prepends valid events, ignores duplicates and rejects invalid payloads', () => {
    const rt = fakeRealtime();
    const { result } = renderHook(() => usePusherDelta([doc('a')], { factory: () => rt.client }));
    act(() => rt.push(doc('b')));
    act(() => rt.push(doc('b')));
    act(() => rt.push({ _id: 'c', caption: 'missing fields' }));
    expect(result.current.posts.map((p) => p._id)).toEqual(['b', 'a']);
    expect(result.current.rejected).toBe(1);
  });

  it('tears down bindings, subscription and socket on unmount', () => {
    const rt = fakeRealtime();
    const { unmount } = renderHook(() => usePusherDelta([], { factory: () => rt.client }));
    unmount();
    expect(rt.channel.unbind_all).toHaveBeenCalledOnce();
    expect(rt.client.unsubscribe).toHaveBeenCalledWith('posts');
    expect(rt.client.disconnect).toHaveBeenCalledOnce();
  });

  it('does not double-insert when the broadcast follows an optimistic insert', () => {
    const rt = fakeRealtime();
    const { result } = renderHook(() => usePusherDelta([], { factory: () => rt.client }));
    act(() => result.current.addLocal(doc('z')));
    act(() => rt.push(doc('z')));
    expect(result.current.posts).toHaveLength(1);
  });
});
