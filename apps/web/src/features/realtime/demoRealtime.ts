import type { RealtimeChannel, RealtimeClient } from './types';

type Callback = (data: unknown) => void;

/**
 * In-browser stand-in for Pusher when VITE_PUSHER_KEY is missing.
 * `demoBus.emit('posts', 'inserted', doc)` behaves like a server broadcast.
 */
class DemoBus {
  private handlers = new Map<string, Set<Callback>>();
  private key = (channel: string, event: string) => `${channel}:${event}`;

  on(channel: string, event: string, cb: Callback) {
    const k = this.key(channel, event);
    if (!this.handlers.has(k)) this.handlers.set(k, new Set());
    this.handlers.get(k)!.add(cb);
  }

  offChannel(channel: string, cbs: Set<Callback>) {
    for (const [k, set] of this.handlers) {
      if (k.startsWith(`${channel}:`)) cbs.forEach((cb) => set.delete(cb));
    }
  }

  emit(channel: string, event: string, data: unknown) {
    this.handlers.get(this.key(channel, event))?.forEach((cb) => cb(data));
  }

  listenerCount(): number {
    let n = 0;
    this.handlers.forEach((s) => (n += s.size));
    return n;
  }
}

export const demoBus = new DemoBus();

export function createDemoRealtime(): RealtimeClient {
  const owned = new Map<string, Set<Callback>>();
  return {
    subscribe(channel) {
      const mine = owned.get(channel) ?? new Set<Callback>();
      owned.set(channel, mine);
      const ch: RealtimeChannel = {
        bind(event, cb) {
          mine.add(cb);
          demoBus.on(channel, event, cb);
        },
        unbind_all() {
          demoBus.offChannel(channel, mine);
          mine.clear();
        },
      };
      return ch;
    },
    unsubscribe(channel) {
      const mine = owned.get(channel);
      if (mine) demoBus.offChannel(channel, mine);
      owned.delete(channel);
    },
    disconnect() {
      owned.forEach((mine, channel) => demoBus.offChannel(channel, mine));
      owned.clear();
    },
  };
}
