import { describe, expect, it, vi } from 'vitest';
import { sampleTokens, startTokenStream } from './tokenStream';

describe('local token stream', () => {
  it('makes the same text every time', () => {
    expect(sampleTokens(500)).toEqual(sampleTokens(500));
    expect(new Set(sampleTokens(500)).size).toBeGreaterThan(10);
  });

  it('delivers every token once and in order, then ends once', async () => {
    const tokens = sampleTokens(300);
    const got: string[] = [];
    const onEnd = vi.fn();
    startTokenStream({ tokens, perSecond: 10_000, onToken: (t) => got.push(t), onEnd });
    await vi.waitFor(() => expect(onEnd).toHaveBeenCalled());
    expect(got).toEqual(tokens);
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it('stop ends the delivery without onEnd', async () => {
    const onToken = vi.fn();
    const onEnd = vi.fn();
    const stop = startTokenStream({ tokens: sampleTokens(1000), perSecond: 10_000, onToken, onEnd });
    await vi.waitFor(() => expect(onToken).toHaveBeenCalled());
    stop();
    const count = onToken.mock.calls.length;
    await new Promise((r) => setTimeout(r, 30));
    expect(onToken).toHaveBeenCalledTimes(count);
    expect(onEnd).not.toHaveBeenCalled();
  });
});
