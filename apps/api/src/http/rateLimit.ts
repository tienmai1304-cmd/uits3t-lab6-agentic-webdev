import type { RequestHandler } from 'express';
import { HttpError } from './errors.js';

export interface Hit {
  /** Requests in the current window, this one included, and in the window before. */
  current: number;
  previous: number;
  /** Takes this request out again, so refused requests do not count. */
  undo(): Promise<void>;
}

export interface CounterStore {
  readonly kind: 'redis' | 'memory';
  hit(currentKey: string, previousKey: string, ttlSeconds: number): Promise<Hit>;
}

export interface RateLimitRule {
  /** Part of the key: routes with the same name share one budget. */
  name: string;
  limit: number;
  windowSeconds: number;
}

/**
 * Sliding window over two fixed counters: the previous window counts for the part of it that
 * still overlaps the last `windowSeconds`. Two small counters per person instead of a list of
 * timestamps, and no burst of 2 × limit around the moment a fixed window restarts.
 */
export async function takeToken(
  store: CounterStore,
  { name, limit, windowSeconds }: RateLimitRule,
  who: string,
  now = Date.now(),
): Promise<{ allowed: true } | { allowed: false; retryAfter: number }> {
  const windowMs = windowSeconds * 1000;
  const index = Math.floor(now / windowMs);
  const elapsed = (now % windowMs) / windowMs;
  const key = (i: number) => `rate:${name}:${who}:${i}`;
  // Twice the window: the counter is still needed as "previous".
  const { current, previous, undo } = await store.hit(key(index), key(index - 1), windowSeconds * 2);
  if (previous * (1 - elapsed) + current <= limit) return { allowed: true };

  await undo();
  const accepted = current - 1;
  // The point in this window, or else in the next one, where one more request fits.
  const fitsAt = accepted < limit ? 1 - (limit - accepted - 1) / previous : 1 + (1 - (limit - 1) / accepted);
  return { allowed: false, retryAfter: Math.max(1, Math.ceil((fitsAt - elapsed) * windowSeconds)) };
}

/** Per signed-in user, so it goes after requireAuth. */
export function rateLimit(store: CounterStore, rule: RateLimitRule): RequestHandler {
  return async (req, res, next) => {
    const result = await takeToken(store, rule, req.user!.uid);
    if (!result.allowed) {
      res.setHeader('Retry-After', String(result.retryAfter));
      throw new HttpError(429, `Too many uploads. Try again in ${result.retryAfter} s.`);
    }
    next();
  };
}

/** Counts in this process only: enough for one instance, and the fallback when Redis is away. */
export function createMemoryCounters(now: () => number = Date.now): CounterStore {
  const counters = new Map<string, { count: number; expiresAt: number }>();
  let nextSweep = 0;
  const live = (key: string) => {
    const entry = counters.get(key);
    return entry && entry.expiresAt > now() ? entry : undefined;
  };
  return {
    kind: 'memory',
    async hit(currentKey, previousKey, ttlSeconds) {
      const t = now();
      if (t >= nextSweep) {
        for (const [key, entry] of counters) if (entry.expiresAt <= t) counters.delete(key);
        nextSweep = t + ttlSeconds * 1000;
      }
      const entry = live(currentKey) ?? { count: 0, expiresAt: 0 };
      entry.count += 1;
      entry.expiresAt = t + ttlSeconds * 1000;
      counters.set(currentKey, entry);
      return {
        current: entry.count,
        previous: live(previousKey)?.count ?? 0,
        undo: async () => {
          entry.count -= 1;
        },
      };
    },
  };
}
