import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { AUTH, OTHER_AUTH, testApp } from '../test/testApp.js';
import { createMemoryCounters, takeToken, type RateLimitRule } from './rateLimit.js';
import { createRedisCounters, type RedisCommands } from './redisCounters.js';

const rule: RateLimitRule = { name: 'test', limit: 4, windowSeconds: 60 };
const START = 60_000 * 1_000; // the first moment of a window

function clock() {
  let t = START;
  const store = createMemoryCounters(() => t);
  return {
    at: (seconds: number) => {
      t = START + seconds * 1000;
    },
    take: (who = 'u1') => takeToken(store, rule, who, t),
  };
}

describe('sliding window', () => {
  it('allows the limit, then refuses and says when to come back', async () => {
    const c = clock();
    for (let i = 0; i < 4; i++) expect(await c.take()).toEqual({ allowed: true });
    // Next window: 4 × (1 − x) + 1 ≤ 4 at x = 0.25, so after 60 + 15 s.
    expect(await c.take()).toEqual({ allowed: false, retryAfter: 75 });
    expect(await c.take('u2')).toEqual({ allowed: true });
  });

  it('does not allow a double burst around the start of a new window', async () => {
    const c = clock();
    c.at(59);
    for (let i = 0; i < 4; i++) await c.take();
    c.at(61);
    expect((await c.take()).allowed).toBe(false);
  });

  it.each([0, 10, 45, 59.5])('the promised waiting time is enough, and not too long (burst at %s s)', async (second) => {
    const c = clock();
    c.at(second);
    for (let i = 0; i < 4; i++) await c.take();
    const refused = await c.take();
    if (refused.allowed) throw new Error('expected a refusal');
    c.at(second + refused.retryAfter - 1.01);
    expect((await c.take()).allowed).toBe(false);
    c.at(second + refused.retryAfter);
    expect((await c.take()).allowed).toBe(true);
  });

  it('the same inside a window that is only partly used', async () => {
    const c = clock();
    for (let i = 0; i < 4; i++) await c.take();
    c.at(90);
    expect((await c.take()).allowed).toBe(true); // 4 × 0.5 + 1
    expect((await c.take()).allowed).toBe(true); // 4 × 0.5 + 2
    const refused = await c.take();
    expect(refused).toEqual({ allowed: false, retryAfter: 15 });
    c.at(105);
    expect((await c.take()).allowed).toBe(true);
  });

  it('refused requests do not make the wait longer', async () => {
    const c = clock();
    for (let i = 0; i < 40; i++) await c.take();
    expect(await c.take()).toEqual({ allowed: false, retryAfter: 75 });
  });
});

describe('Redis counters', () => {
  const working = () => {
    const counts = new Map<string, number>();
    return {
      incrAndGet: vi.fn<RedisCommands['incrAndGet']>(async (key, previous) => {
        counts.set(key, (counts.get(key) ?? 0) + 1);
        return { current: counts.get(key)!, previous: counts.get(previous) ?? 0 };
      }),
      decr: vi.fn<RedisCommands['decr']>(async (key) => void counts.set(key, counts.get(key)! - 1)),
    };
  };

  it('counts in Redis, with an expiry of two windows, and takes refused requests back', async () => {
    const redis = working();
    const store = createRedisCounters(redis);
    for (let i = 0; i < 5; i++) await takeToken(store, rule, 'u1', START);
    expect(redis.incrAndGet).toHaveBeenLastCalledWith('rate:test:u1:1000', 'rate:test:u1:999', 120);
    expect(redis.decr.mock.calls).toEqual([['rate:test:u1:1000']]);
  });

  it('still limits, from memory, while Redis is away', async () => {
    const down = { incrAndGet: vi.fn(async () => Promise.reject(new Error('offline'))), decr: vi.fn() };
    const store = createRedisCounters(down);
    const answers = [];
    for (let i = 0; i < 5; i++) answers.push((await takeToken(store, rule, 'u1', Date.now())).allowed);
    expect(answers.slice(0, 4)).toEqual([true, true, true, true]);
    expect(down.decr).not.toHaveBeenCalled();
  });

  it('a lost undo does not fail the request', async () => {
    const redis = working();
    redis.decr.mockRejectedValue(new Error('offline'));
    const store = createRedisCounters(redis);
    for (let i = 0; i < 4; i++) await takeToken(store, rule, 'u1', START);
    expect((await takeToken(store, rule, 'u1', START)).allowed).toBe(false);
  });
});

describe('signing uploads', () => {
  const image = { mimeType: 'image/png', size: 100 };
  const sign = (app: ReturnType<typeof testApp>, path: string, auth = AUTH, body: object = image) =>
    request(app).post(path).set('Authorization', auth).send(body);

  it('answers 429 with Retry-After, for this person only, over all routes that sign', async () => {
    const app = testApp({ signLimit: { limit: 2, windowSeconds: 60 } });
    await sign(app, '/api/v2/media/sign').expect(200);
    await sign(app, '/api/v2/pulse/reels/sign', AUTH, { mimeType: 'video/mp4', size: 100 }).expect(200);
    const refused = await sign(app, '/api/v2/media/sign').set('Origin', 'http://localhost:5173').expect(429);
    expect(Number(refused.headers['retry-after'])).toBeGreaterThan(0);
    expect(refused.headers['access-control-expose-headers']).toBe('Retry-After');
    expect(refused.body.error).toMatch(/^Too many uploads\. Try again in \d+ s\.$/);
    await sign(app, '/api/v2/media/sign-cloudinary').expect(429);
    await sign(app, '/api/v2/pulse/reels/sign', AUTH, { mimeType: 'video/mp4', size: 100 }).expect(429);
    await sign(app, '/api/v2/media/sign', OTHER_AUTH).expect(200);
  });

  it('requests without sign-in are refused before they are counted', async () => {
    const app = testApp({ signLimit: { limit: 1, windowSeconds: 60 } });
    for (let i = 0; i < 3; i++) await request(app).post('/api/v2/media/sign').send(image).expect(401);
    await sign(app, '/api/v2/media/sign').expect(200);
  });
});
