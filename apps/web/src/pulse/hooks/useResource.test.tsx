import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useResource } from './useResource';

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: Error) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('useResource', () => {
  it('aborts the old request and ignores its late response when the key changes', async () => {
    const a = deferred<string>();
    const b = deferred<string>();
    const signals: AbortSignal[] = [];
    const { result, rerender } = renderHook(
      ({ id }: { id: 'a' | 'b' }) =>
        useResource(id, (signal) => {
          signals.push(signal);
          return id === 'a' ? a.promise : b.promise;
        }),
      { initialProps: { id: 'a' } as { id: 'a' | 'b' } },
    );
    rerender({ id: 'b' });
    expect(signals.map((s) => s.aborted)).toEqual([true, false]);
    await act(async () => b.resolve('data b'));
    await act(async () => a.resolve('data a'));
    expect(result.current.resource).toEqual({ status: 'ready', data: 'data b', error: null });
  });

  it('aborts on unmount', () => {
    let seen: AbortSignal | undefined;
    const { unmount } = renderHook(() =>
      useResource('k', (signal) => {
        seen = signal;
        return new Promise<never>(() => {});
      }),
    );
    unmount();
    expect(seen?.aborted).toBe(true);
  });

  it('reports errors and recovers with reload()', async () => {
    const load = vi.fn<() => Promise<number>>().mockRejectedValueOnce(new Error('HTTP 503')).mockResolvedValueOnce(7);
    const { result } = renderHook(() => useResource('k', load));
    await waitFor(() => expect(result.current.resource).toMatchObject({ status: 'error', error: 'HTTP 503' }));
    act(() => result.current.reload());
    expect(result.current.resource.status).toBe('loading');
    await waitFor(() => expect(result.current.resource.data).toBe(7));
    act(() => result.current.replace(8));
    expect(result.current.resource.data).toBe(8);
    expect(load).toHaveBeenCalledTimes(2);
  });
});
