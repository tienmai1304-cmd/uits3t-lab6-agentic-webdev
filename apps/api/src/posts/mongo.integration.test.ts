import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildObjectKey } from '../media/policy.js';
import { createPusherPublisher } from '../realtime/publisher.js';
import { AUTH, testApp, TEST_UID } from '../test/testApp.js';
import { broadcastPostChanges, createMongoTokenStore } from './changeStream.js';
import { PostModel, preparePostIndexes } from './model.js';
import { createMongoRepository } from './repository.js';

/** Real replica set, like pulse/mongo.integration.test.ts. Skipped without MONGODB_TEST_URI; CI starts one. */
const uri = process.env.MONGODB_TEST_URI;
const post = { username: 'fan', caption: 'round 12', mediaUrl: `http://127.0.0.1:4000/dev-bucket/${buildObjectKey(TEST_UID, 'image/png')}` };
const INDEX = 'clientRequestId_1';

describe.skipIf(!uri)('Posts on MongoDB', () => {
  const repo = createMongoRepository();

  beforeAll(async () => {
    await mongoose.connect(uri!);
    // The suite deletes data, so refuse anything that is not clearly a test database.
    if (!mongoose.connection.name.includes('test')) throw new Error('MONGODB_TEST_URI must name a *test* database');
    await preparePostIndexes();
  }, 30_000);
  beforeEach(async () => {
    await PostModel.deleteMany({});
  });
  afterAll(() => mongoose.disconnect());

  it('10 identical HTTP requests at once create exactly one post', async () => {
    const app = testApp({ posts: repo });
    const payload = { ...post, clientRequestId: crypto.randomUUID() };
    const answers = await Promise.all(
      Array.from({ length: 10 }, () => request(app).post('/api/v2/posts').set('Authorization', AUTH).send(payload)),
    );
    expect(answers.map((r) => r.status).sort()).toEqual([...Array<number>(9).fill(200), 201]);
    expect(new Set(answers.map((r) => r.body._id)).size).toBe(1);
    expect(await PostModel.countDocuments({})).toBe(1);
  });

  it('repeats return the first post, another author gets a conflict', async () => {
    const id = crypto.randomUUID();
    const first = await repo.createOnce('u1', post, id);
    expect(first.kind).toBe('created');
    expect(await repo.createOnce('u1', { ...post, caption: 'changed' }, id)).toEqual({ ...first, kind: 'repeated' });
    expect(await repo.createOnce('u2', post, id)).toEqual({ kind: 'conflict' });
  });

  it('a hidden post leaves the public reads and comes back, and older posts count as visible', async () => {
    const [a, b] = [await repo.create('u1', post), await repo.create('u1', { ...post, caption: 'stays' })];
    expect(await repo.setHidden(a._id, true)).toEqual({ ...a, hidden: true });
    const captions = async () => (await repo.list({ limit: 50 })).items.map((p) => p._id);
    expect(await captions()).toEqual([b._id]);
    expect(await repo.get(a._id)).toBeNull();
    expect(await repo.setReaction(a._id, 'like', 'u2', true)).toBeNull();
    expect((await repo.listAll({ limit: 50 })).items.map((p) => p.hidden)).toEqual([false, true]);
    await repo.setHidden(a._id, false);
    expect(await captions()).toEqual([b._id, a._id]);
    expect(await repo.setHidden('not-an-id', true)).toBeNull();
  });

  it('the change stream reports new and hidden posts, and after a restart what happened in between', async () => {
    const tokens = createMongoTokenStore();
    await tokens.clear();
    const trigger = vi.fn(async (..._args: unknown[]) => ({}));
    const sent = () => trigger.mock.calls.map(([, event, data]) => `${String(event)} ${(data as { _id: string })._id}`);
    const run = async () => {
      const broadcast = await broadcastPostChanges(createPusherPublisher({ trigger }), tokens);
      await vi.waitFor(() => expect(broadcast.active()).toBe(true), 10_000);
      return broadcast;
    };
    const first = await run();
    const a = await repo.create('u1', post);
    await repo.setReaction(a._id, 'like', 'u2', true);
    try {
      await vi.waitFor(() => expect(sent()).toEqual([`post.created ${a._id}`]), 10_000);
    } finally {
      await first.close();
    }
    expect(trigger.mock.calls[0]![2]).toEqual(a);

    // Nobody is listening now.
    await repo.setHidden(a._id, true);
    const b = await repo.create('u1', post);
    trigger.mockClear();
    const second = await broadcastPostChanges(createPusherPublisher({ trigger }), tokens);
    try {
      await vi.waitFor(() => expect(sent()).toEqual([`post.hidden ${a._id}`, `post.created ${b._id}`]), 10_000);
    } finally {
      await second.close();
    }

    // A token from nowhere: start from now instead of staying silent.
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await tokens.save({ _data: '826500000000000001' });
    await (await run()).close();
    expect(await tokens.load()).toBeNull();
    vi.restoreAllMocks();
  }, 40_000);

  it('the index can be built over posts that have no id, and those stay out of it', async () => {
    await PostModel.collection.dropIndex(INDEX);
    const old = { authorUid: 'u1', ...post, createdAt: new Date(), updatedAt: new Date() };
    // Missing in posts from production; null is what a careless import could leave behind.
    await PostModel.collection.insertMany([{ ...old }, { ...old }, { ...old, clientRequestId: null }, { ...old, clientRequestId: null }] as never[]);
    await PostModel.createIndexes();
    expect((await PostModel.collection.indexes()).find((i) => i.name === INDEX)).toMatchObject({ unique: true });

    await Promise.all([repo.create('u1', post), repo.create('u1', post)]);
    const { items } = await repo.list({ limit: 50 });
    expect(items).toHaveLength(6);
    expect(items.every((p) => !('clientRequestId' in p))).toBe(true);
    const id = crypto.randomUUID();
    await repo.createOnce('u1', post, id);
    expect((await repo.createOnce('u1', post, id)).kind).toBe('repeated');
  });
});
