import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { RealtimeClient } from '../realtime';
import { CLUB } from './seed';
import { nextFixture, playFixture } from './simulate';
import { MATCHDAY_CHANNEL, RESULT_EVENT, useMatchday } from './useMatchday';

function fakeRealtime() {
  const handlers = new Map<string, (data: unknown) => void>();
  const client: RealtimeClient = {
    subscribe: vi.fn(() => ({ bind: (event: string, cb: (d: unknown) => void) => void handlers.set(event, cb), unbind_all: vi.fn() })),
    unsubscribe: vi.fn(),
    disconnect: vi.fn(),
  };
  return { client, emit: (event: string, data: unknown) => act(() => handlers.get(event)?.(data)) };
}

describe('useMatchday', () => {
  it('subscribes once, applies validated results and counts invalid payloads', () => {
    const rt = fakeRealtime();
    const { result, unmount } = renderHook(() => useMatchday(() => rt.client));
    expect(rt.client.subscribe).toHaveBeenCalledWith(MATCHDAY_CHANNEL);

    const loss = playFixture(nextFixture(result.current.state, CLUB), CLUB, 'L');
    rt.emit(RESULT_EVENT, loss);
    expect(result.current.state.latest).toEqual(loss);
    expect(result.current.state.matchday).toBe(12);

    rt.emit(RESULT_EVENT, { ...loss, id: 'bad', homeGoals: null });
    rt.emit(RESULT_EVENT, 'not a match');
    expect(result.current.rejected).toBe(2);
    expect(result.current.state.latest).toEqual(loss);

    unmount();
    expect(rt.client.unsubscribe).toHaveBeenCalledWith(MATCHDAY_CHANNEL);
    expect(rt.client.disconnect).toHaveBeenCalled();
    expect(rt.client.subscribe).toHaveBeenCalledTimes(1);
  });
});
