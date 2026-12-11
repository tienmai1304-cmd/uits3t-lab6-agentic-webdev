import { describe, expect, it, vi } from 'vitest';
import { createDemoRealtime, demoBus } from './demoRealtime';

describe('demo realtime bus', () => {
  it('delivers events and leaves zero listeners after teardown', () => {
    const before = demoBus.listenerCount();
    const client = createDemoRealtime();
    const cb = vi.fn();
    client.subscribe('posts').bind('inserted', cb);
    demoBus.emit('posts', 'inserted', { ok: 1 });
    expect(cb).toHaveBeenCalledWith({ ok: 1 });
    client.disconnect();
    demoBus.emit('posts', 'inserted', { ok: 2 });
    expect(cb).toHaveBeenCalledTimes(1);
    expect(demoBus.listenerCount()).toBe(before);
  });
});
