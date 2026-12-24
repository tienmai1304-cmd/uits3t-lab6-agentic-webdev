import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { takeToken } from './rateLimit.js';
import { connectRedis, createRedisCounters } from './redisCounters.js';

/** Real Redis: REDIS_TEST_URL=redis://127.0.0.1:6380 npx vitest run apps/api/src/http. CI starts one. */
const url = process.env.REDIS_TEST_URL;
const rule = { name: 'it', limit: 5, windowSeconds: 60 };

describe.skipIf(!url)('Rate limit on Redis', () => {
  let redis: ReturnType<typeof connectRedis>;
  beforeAll(async () => {
    redis = connectRedis(url!);
    await vi.waitFor(() => redis.commands.incrAndGet(`rate:ready:${crypto.randomUUID()}`, 'rate:none', 5), 10_000);
  }, 15_000);
  afterAll(() => redis.close());

  it('lets exactly the limit through when 20 requests arrive at once, from two instances', async () => {
    // A failing fallback: this test must not pass by counting in memory.
    const noFallback = { kind: 'memory' as const, hit: () => Promise.reject(new Error('Redis was not used')) };
    const stores = [createRedisCounters(redis.commands, noFallback), createRedisCounters(redis.commands, noFallback)];
    const who = crypto.randomUUID();
    const now = Date.now();
    const answers = await Promise.all(Array.from({ length: 20 }, (_, i) => takeToken(stores[i % 2]!, rule, who, now)));
    expect(answers.filter((a) => a.allowed)).toHaveLength(5);
    // The 15 refused ones were taken back.
    const key = (i: number) => `rate:it:${who}:${Math.floor(now / 60_000) + i}`;
    expect(await redis.commands.incrAndGet(key(0), key(-1), 60)).toEqual({ current: 6, previous: 0 });
  });
});

describe('connectRedis without a server', () => {
  it('fails fast, so the limiter counts in memory', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const dead = connectRedis('redis://:secret@127.0.0.1:1');
    try {
      const started = Date.now();
      expect((await takeToken(createRedisCounters(dead.commands), rule, 'u1')).allowed).toBe(true);
      expect(Date.now() - started).toBeLessThan(1_000);
      await vi.waitFor(() => expect(log).toHaveBeenCalledOnce());
      expect(String(log.mock.calls[0])).not.toMatch(/secret|127\.0\.0\.1/);
    } finally {
      dead.close();
      log.mockRestore();
    }
  });
});
