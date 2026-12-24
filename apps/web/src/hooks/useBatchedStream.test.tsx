import { act, render, renderHook } from '@testing-library/react';
import * as React from 'react';
import { StrictMode, useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useBatchedStream } from './useBatchedStream';

vi.mock('react', async (original) => {
  const real = await original<typeof React>();
  return { ...real, startTransition: vi.fn(real.startTransition) };
});

/** Animation frames under test control; none fires by itself, like in a background tab. */
let frames = new Map<number, FrameRequestCallback>();
let nextId = 1;
beforeEach(() => {
  frames = new Map();
  vi.mocked(React.startTransition).mockClear();
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    frames.set(nextId, cb);
    return nextId++;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => void frames.delete(id));
});
afterEach(() => vi.unstubAllGlobals());

function frame() {
  const due = [...frames.values()];
  frames.clear();
  act(() => due.forEach((cb) => cb(performance.now())));
}

const TOKENS = Array.from({ length: 1000 }, (_, i) => `t${i} `);

function counted(strict = false) {
  let renders = 0;
  const hook = renderHook(
    () => {
      renders += 1;
      return useBatchedStream();
    },
    strict ? { wrapper: StrictMode } : {},
  );
  const first = renders;
  return { ...hook, updates: () => renders - first };
}

describe('useBatchedStream', () => {
  it('1,000 tokens over 20 frames cause at most 20 renders, all inside a transition', () => {
    const { result, updates } = counted();
    for (let f = 0; f < 20; f += 1) {
      // One act per token: without the buffer every token would render.
      for (const token of TOKENS.slice(f * 50, f * 50 + 50)) act(() => result.current.push(token));
      expect(frames.size).toBe(1);
      frame();
    }
    expect(result.current.text).toBe(TOKENS.join(''));
    expect(updates()).toBeLessThanOrEqual(20);
    expect(React.startTransition).toHaveBeenCalledTimes(20);
  });

  it('background tab: without frames nothing renders, and the end of the stream shows every token', () => {
    const { result, updates } = counted();
    act(() => TOKENS.forEach(result.current.push));
    expect(result.current.text).toBe('');
    expect(updates()).toBe(0);
    act(() => result.current.finish());
    expect(result.current.text).toBe(TOKENS.join(''));
    expect(frames.size).toBe(0);
  });

  it('background tab: when frames come back before the end, the waiting tokens appear in order', () => {
    const { result } = counted();
    act(() => TOKENS.slice(0, 700).forEach(result.current.push));
    frame();
    act(() => TOKENS.slice(700).forEach(result.current.push));
    act(() => result.current.finish());
    expect(result.current.text).toBe(TOKENS.join(''));
  });

  it('finish with an empty buffer renders nothing', () => {
    const { result, updates } = counted();
    act(() => result.current.finish());
    expect(updates()).toBe(0);
  });

  it('unmount cancels the frame, and a late token asks for no new one', () => {
    const { result, unmount } = counted();
    act(() => result.current.push('a'));
    unmount();
    expect(frames.size).toBe(0);
    result.current.push('b');
    expect(frames.size).toBe(0);
  });

  it('reset drops the old text, also what is still waiting', () => {
    const { result } = counted();
    act(() => result.current.push('shown'));
    frame();
    act(() => {
      result.current.push('waiting');
      result.current.reset();
      result.current.push('new');
    });
    frame();
    expect(result.current.text).toBe('new');
  });

  describe('in StrictMode', () => {
    it('shows every token exactly once', () => {
      const { result } = counted(true);
      for (const token of TOKENS.slice(0, 10)) {
        act(() => result.current.push(token));
        frame();
      }
      act(() => result.current.push('last'));
      act(() => result.current.finish());
      expect(result.current.text).toBe(`${TOKENS.slice(0, 10).join('')}last`);
    });

    it('a stream started in an effect survives the extra unmount, without a double start', () => {
      function Stream() {
        const { text, push, reset } = useBatchedStream();
        useEffect(() => {
          reset();
          push('hello ');
          push('world');
        }, [push, reset]);
        return <p>{text}</p>;
      }
      const { container } = render(<Stream />, { wrapper: StrictMode });
      frame();
      expect(container).toHaveTextContent('hello world');
    });

    it('keeps tokens that a child pushed before this hook was mounted', () => {
      let sent = false;
      function Child({ push }: { push: (t: string) => void }) {
        useEffect(() => {
          if (!sent) push('early');
          sent = true;
        }, [push]);
        return null;
      }
      function Parent() {
        const { text, push } = useBatchedStream();
        return (
          <p>
            {text}
            <Child push={push} />
          </p>
        );
      }
      const { container } = render(<Parent />, { wrapper: StrictMode });
      frame();
      expect(container).toHaveTextContent('early');
    });
  });
});
