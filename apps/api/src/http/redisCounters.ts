import { createClient } from 'redis';
import { createMemoryCounters, type CounterStore } from './rateLimit.js';

/** The three operations the limiter needs, so tests can pass a fake. */
export interface RedisCommands {
  /** INCR + EXPIRE + GET in one transaction: a counter can never stay behind without an expiry. */
  incrAndGet(currentKey: string, previousKey: string, ttlSeconds: number): Promise<{ current: number; previous: number }>;
  decr(key: string): Promise<void>;
}

/** Redis shares the counters between API instances. When it does not answer, this process counts by itself. */
export function createRedisCounters(redis: RedisCommands, fallback: CounterStore = createMemoryCounters()): CounterStore {
  return {
    kind: 'redis',
    async hit(currentKey, previousKey, ttlSeconds) {
      try {
        const counts = await redis.incrAndGet(currentKey, previousKey, ttlSeconds);
        return {
          ...counts,
          // Lost undo: the counter is one too high until it expires. No reason to fail the request.
          undo: () => redis.decr(currentKey).catch(() => {}),
        };
      } catch {
        // connectRedis logs outages; one line per request here would flood the log.
        return fallback.hit(currentKey, previousKey, ttlSeconds);
      }
    },
  };
}

const COMMAND_TIMEOUT_MS = 500;

/** Connects in the background: the API starts, and signs uploads, with or without Redis. */
export function connectRedis(url: string): { commands: RedisCommands; close(): void } {
  const client = createClient({
    url,
    // Fail at once while disconnected instead of holding requests back until Redis returns.
    disableOfflineQueue: true,
    commandOptions: { timeout: COMMAND_TIMEOUT_MS, rejectInFlight: true },
    socket: { connectTimeout: 5_000, reconnectStrategy: (retries) => Math.min(1_000 * 2 ** retries, 30_000) },
  });
  let down = false;
  client.on('error', (err: Error & { code?: string }) => {
    // Once per outage, and only the code: messages can contain the address.
    if (!down) console.error(`[api] Redis is not available, rate limits are counted in memory (${err.code ?? err.name})`);
    down = true;
  });
  client.on('ready', () => {
    if (down) console.log('[api] Redis is back');
    down = false;
  });
  client.connect().catch(() => {}); // reported by the 'error' event
  return {
    commands: {
      async incrAndGet(currentKey, previousKey, ttlSeconds) {
        const [current, , previous] = await client.multi().incr(currentKey).expire(currentKey, ttlSeconds).get(previousKey).exec();
        return { current: Number(current), previous: Number(previous ?? 0) };
      },
      async decr(key) {
        await client.decr(key);
      },
    },
    close: () => client.destroy(),
  };
}
