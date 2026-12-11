import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Post } from '../../types/post';
import type { RealtimeClient } from '../realtime';
import { usePusherDelta } from './usePusherDelta';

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
