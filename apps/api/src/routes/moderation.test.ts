import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createMemoryModeration } from '../moderation/memoryStore.js';
import { createMemoryRepository } from '../posts/repository.js';
import type { RealtimePublisher } from '../realtime/publisher.js';
import { AUTH, OTHER_AUTH, testApp, TEST_UID, type TestAppOverrides } from '../test/testApp.js';

const BASE = '/api/v2/moderation';
afterEach(() => vi.restoreAllMocks());

async function setup(overrides: TestAppOverrides = {}) {
  const posts = createMemoryRepository();
  const moderation = createMemoryModeration();
  await moderation.roles.grant(TEST_UID, 'moderator');
  const publish = vi.fn<RealtimePublisher['publish']>(async () => {});
  const app = testApp({ posts, moderation, realtime: { name: 'pusher', publish }, ...overrides });
  const post = await posts.create('author', { username: 'fan', caption: 'bad post', mediaUrl: 'https://cdn.example.com/a.png' });
  const change = (hidden: boolean, id = post._id, auth = AUTH, reason = 'spam link') =>
    request(app).put(`${BASE}/posts/${id}/visibility`).set('Authorization', auth).send({ hidden, reason });
  const log = async () => (await request(app).get(`${BASE}/log`).set('Authorization', AUTH).expect(200)).body.items;
  return { app, posts, moderation, publish, post, change, log };
}

describe('moderation routes', () => {
  it('a hidden post disappears from every public route, and the log says who, what and why', async () => {
    const { app, post, change, log, publish } = await setup();
    const res = await change(true).expect(200);
    expect(res.body).toMatchObject({ _id: post._id, hidden: true });
    expect((await request(app).get('/api/v2/posts').expect(200)).body.items).toEqual([]);
    await request(app).get(`/api/v2/posts/${post._id}`).expect(404);
    await request(app).patch(`/api/v2/posts/${post._id}/like`).set('Authorization', OTHER_AUTH).send({ liked: true }).expect(404);
    expect(await log()).toMatchObject([{ actorUid: TEST_UID, action: 'post_hide', targetId: post._id, reason: 'spam link' }]);
    // Subscribers learn which post to remove, not why.
    expect(publish.mock.calls).toEqual([['posts', 'post.hidden', { _id: post._id }]]);
  });

  it('leaves publishing to the change stream while that runs', async () => {
    const { publish, change } = await setup({ postsStreamActive: () => true });
    await change(true).expect(200);
    expect(publish).not.toHaveBeenCalled();
  });

  it('moderators still see it, can restore it, and public answers never mention `hidden`', async () => {
    const { app, post, change, log } = await setup();
    await change(true).expect(200);
    const all = await request(app).get(`${BASE}/posts`).set('Authorization', AUTH).expect(200);
    expect(all.body.items).toMatchObject([{ _id: post._id, hidden: true }]);
    await change(false).expect(200);
    const [visible] = (await request(app).get('/api/v2/posts').expect(200)).body.items;
    expect(visible).toEqual(post);
    expect((await log()).map((r: { action: string }) => r.action)).toEqual(['post_restore', 'post_hide']);
  });

  it('a repeated request changes nothing and logs nothing', async () => {
    const { change, log, publish } = await setup();
    await change(true).expect(200);
    await change(true).expect(200);
    expect(await log()).toHaveLength(1);
    expect(publish).toHaveBeenCalledTimes(1);
  });

  it('403 for signed-in people without the role, on every route', async () => {
    const { app, post, change, log } = await setup();
    await change(true, post._id, OTHER_AUTH).expect(403);
    for (const path of ['posts', 'log']) await request(app).get(`${BASE}/${path}`).set('Authorization', OTHER_AUTH).expect(403);
    for (const path of ['posts', 'log', 'me']) await request(app).get(`${BASE}/${path}`).expect(401);
    expect(await log()).toEqual([]);
  });

  it('needs a reason and an existing post, and logs neither mistake', async () => {
    const { change, log } = await setup();
    await change(true, undefined, AUTH, '  ').expect(400);
    await change(true, 'does-not-exist').expect(404);
    expect(await log()).toEqual([]);
  });

  it('nothing is hidden when the log cannot be written', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { app, moderation, change } = await setup();
    moderation.audit.append = () => Promise.reject(new Error('PostgreSQL is down'));
    await change(true).expect(500);
    expect((await request(app).get('/api/v2/posts')).body.items).toHaveLength(1);
  });

  it('a change that fails after it was logged gets a second entry', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { posts, change, log } = await setup();
    posts.setHidden = () => Promise.reject(new Error('MongoDB is down'));
    await change(true).expect(500);
    expect(await log()).toMatchObject([{ action: 'post_change_failed', reason: 'Entry 1 was not carried out' }, { action: 'post_hide' }]);
  });
});

describe('demo role and missing configuration', () => {
  const as = (app: ReturnType<typeof testApp>, method: 'get' | 'put', path: string) => request(app)[method](`${BASE}/${path}`).set('Authorization', OTHER_AUTH);

  it('in the demo a visitor can become a moderator', async () => {
    const { app } = await setup();
    expect((await as(app, 'get', 'me').expect(200)).body).toEqual({ configured: true, roles: [], canModerate: false, demoRoles: true });
    await as(app, 'put', 'demo-role').expect(204);
    expect((await as(app, 'get', 'me')).body).toMatchObject({ roles: ['moderator'], canModerate: true });
    await as(app, 'get', 'log').expect(200);
  });

  it('outside the demo that route does not exist', async () => {
    const { app } = await setup({ demoRoles: false });
    await as(app, 'put', 'demo-role').expect(404);
    await as(app, 'get', 'log').expect(403);
  });

  it('without a store: 503, except for the question whether it is there', async () => {
    const { app } = await setup({ moderation: null });
    expect((await as(app, 'get', 'me').expect(200)).body).toEqual({ configured: false, roles: [], canModerate: false, demoRoles: false });
    for (const [method, path] of [['get', 'log'], ['get', 'posts'], ['put', 'demo-role']] as const) await as(app, method, path).expect(503);
    await request(app).get('/api/v2/posts').expect(200);
  });
});
