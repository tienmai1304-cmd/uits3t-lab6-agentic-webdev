import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { encodeCursor } from '../posts/cursor.js';
import { createMemoryRepository } from '../posts/repository.js';
import { testApp } from '../test/testApp.js';

const MEDIA = 'http://127.0.0.1:4000/dev-bucket/evidence/x.png';

/** Seeds `count` posts; every `sameEvery` posts share one timestamp to exercise tie-breaking. */
async function seeded(count: number, sameEvery = 1) {
  let tick = 0;
  const base = Date.parse('2026-12-01T00:00:00.000Z');
  const posts = createMemoryRepository({ now: () => new Date(base + Math.floor(tick++ / sameEvery) * 1000) });
  for (let i = 0; i < count; i++) {
    await posts.create('demo-author', { username: 'fan', caption: `post ${i}`, mediaUrl: MEDIA });
  }
  return testApp({ posts });
}

type Page = { items: { _id: string; caption: string; createdAt: string }[]; nextCursor: string | null };

async function walk(app: Awaited<ReturnType<typeof seeded>>, limit = 20): Promise<Page[]> {
  const pages: Page[] = [];
  let cursor: string | null = null;
  do {
    const url: string = `/api/v2/posts?limit=${limit}${cursor ? `&cursor=${cursor}` : ''}`;
    const body = (await request(app).get(url).expect(200)).body as Page;
    pages.push(body);
    cursor = body.nextCursor;
  } while (cursor && pages.length < 20);
  return pages;
}

describe('GET /api/v2/posts cursor pagination', () => {
  it('returns an empty page with no cursor when there are no posts', async () => {
    const res = await request(testApp()).get('/api/v2/posts').expect(200);
    expect(res.body).toEqual({ items: [], nextCursor: null });
  });

  it('defaults to 20 items, newest first', async () => {
    const res = await request(await seeded(25)).get('/api/v2/posts').expect(200);
    const body = res.body as Page;
    expect(body.items).toHaveLength(20);
    expect(body.items[0]?.caption).toBe('post 24');
    const times = body.items.map((p) => p.createdAt);
    expect([...times].sort().reverse()).toEqual(times);
    expect(body.nextCursor).toEqual(expect.any(String));
  });

  it('walks every post exactly once across pages', async () => {
    const pages = await walk(await seeded(45));
    expect(pages.map((p) => p.items.length)).toEqual([20, 20, 5]);
    const captions = pages.flatMap((p) => p.items.map((i) => i.caption));
    expect(new Set(captions).size).toBe(45);
    expect(pages.at(-1)?.nextCursor).toBeNull();
  });

  it('does not skip or repeat posts that share a createdAt across a page boundary', async () => {
    // 3 posts per second → page boundaries fall inside timestamp ties.
    const pages = await walk(await seeded(12, 3), 5);
    const ids = pages.flatMap((p) => p.items.map((i) => i._id));
    expect(ids).toHaveLength(12);
    expect(new Set(ids).size).toBe(12);
  });

  it('honours ?limit and caps it at 50', async () => {
    const app = await seeded(3);
    const res = await request(app).get('/api/v2/posts?limit=2').expect(200);
    expect(res.body.items).toHaveLength(2);
    await request(app).get('/api/v2/posts?limit=51').expect(400);
  });

  it('does not return posts created after the first page when following the cursor', async () => {
    const posts = createMemoryRepository();
    const app = testApp({ posts });
    for (let i = 0; i < 3; i++) await posts.create('a', { username: 'fan', caption: `old ${i}`, mediaUrl: MEDIA });
    const first = await request(app).get('/api/v2/posts?limit=2').expect(200);
    await posts.create('a', { username: 'fan', caption: 'brand new', mediaUrl: MEDIA });
    const second = await request(app).get(`/api/v2/posts?limit=2&cursor=${first.body.nextCursor}`).expect(200);
    expect(second.body.items.map((p: { caption: string }) => p.caption)).not.toContain('brand new');
  });

  it('rejects malformed cursors with 400', async () => {
    const app = testApp();
    await request(app).get('/api/v2/posts?cursor=not-base64-json').expect(400);
    const wrongShape = Buffer.from(JSON.stringify({ t: 'yesterday', id: 'x' })).toString('base64url');
    await request(app).get(`/api/v2/posts?cursor=${wrongShape}`).expect(400);
  });

  it('cursor round-trips the last item', () => {
    const cursor = encodeCursor({ createdAt: '2026-12-01T00:00:00.000Z', _id: 'abc' });
    expect(JSON.parse(Buffer.from(cursor, 'base64url').toString())).toEqual({ t: '2026-12-01T00:00:00.000Z', id: 'abc' });
  });
});

describe('GET /api/v2/posts/:id', () => {
  it('returns one post by id and 404 for unknown ids', async () => {
    const posts = createMemoryRepository();
    const created = await posts.create('a', { username: 'fan', caption: 'detail', mediaUrl: MEDIA });
    const app = testApp({ posts });
    const res = await request(app).get(`/api/v2/posts/${created._id}`).expect(200);
    expect(res.body).toEqual(created);
    await request(app).get('/api/v2/posts/does-not-exist').expect(404);
  });
});
