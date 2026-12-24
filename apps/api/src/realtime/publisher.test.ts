import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadEnv, pusherConfig } from '../config.js';
import { AUTH, TEST_UID, testApp } from '../test/testApp.js';
import { createPusherPublisher, noopPublisher, POST_CREATED, POSTS_CHANNEL, publishSafely } from './publisher.js';

const body = { username: 'fan', caption: 'round 12', mediaUrl: `http://127.0.0.1:4000/dev-bucket/evidence/${TEST_UID}/1-a.png` };

afterEach(() => vi.restoreAllMocks());

describe('realtime publisher', () => {
  it('POST /api/v2/posts publishes post.created on the posts channel after insert', async () => {
    const trigger = vi.fn(async () => ({}));
    const app = testApp({ realtime: createPusherPublisher({ trigger }) });
    const res = await request(app).post('/api/v2/posts').set('Authorization', AUTH).send(body).expect(201);
    expect(trigger).toHaveBeenCalledTimes(1);
    expect(trigger).toHaveBeenCalledWith(POSTS_CHANNEL, POST_CREATED, res.body);
    expect(POST_CREATED).toBe('post.created');
  });

  it('does not publish when the request is rejected', async () => {
    const trigger = vi.fn(async () => ({}));
    const app = testApp({ realtime: createPusherPublisher({ trigger }) });
    await request(app).post('/api/v2/posts').send(body).expect(401);
    await request(app).post('/api/v2/posts').set('Authorization', AUTH).send({ ...body, caption: '' }).expect(400);
    expect(trigger).not.toHaveBeenCalled();
  });

  it('a Pusher outage does not fail the already-stored post', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const app = testApp({ realtime: createPusherPublisher({ trigger: async () => Promise.reject(new Error('503')) }) });
    await request(app).post('/api/v2/posts').set('Authorization', AUTH).send(body).expect(201);
    const feed = await request(app).get('/api/v2/posts').expect(200);
    expect(feed.body.items).toHaveLength(1);
  });

  it('is a no-op in demo mode (no PUSHER_* env)', async () => {
    expect(pusherConfig(loadEnv({}))).toBeNull();
    expect(await publishSafely(noopPublisher, POSTS_CHANNEL, POST_CREATED, {})).toBe(true);
    const health = await request(testApp()).get('/api/health');
    expect(health.body.realtime).toBe('noop');
  });

  it('builds a complete config only when all four keys are present', () => {
    const full = { PUSHER_APP_ID: '1', PUSHER_KEY: 'k', PUSHER_SECRET: 's', PUSHER_CLUSTER: 'ap1' };
    expect(pusherConfig(loadEnv(full))).toEqual({ appId: '1', key: 'k', secret: 's', cluster: 'ap1' });
    expect(pusherConfig(loadEnv({ ...full, PUSHER_SECRET: undefined }))).toBeNull();
  });
});
