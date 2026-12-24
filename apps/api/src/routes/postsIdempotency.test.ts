import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { buildObjectKey } from '../media/policy.js';
import { createMemoryRepository } from '../posts/repository.js';
import type { RealtimePublisher } from '../realtime/publisher.js';
import { AUTH, OTHER_AUTH, OTHER_UID, testApp, TEST_UID } from '../test/testApp.js';

const image = (uid: string) => `http://127.0.0.1:4000/dev-bucket/${buildObjectKey(uid, 'image/png')}`;
const body = (over: object = {}) => ({ username: 'fan', caption: 'round 12', mediaUrl: image(TEST_UID), ...over });

function setup(streamActive = false) {
  const publish = vi.fn<RealtimePublisher['publish']>(async () => {});
  const app = testApp({ posts: createMemoryRepository(), realtime: { name: 'pusher', publish }, postsStreamActive: () => streamActive });
  const send = (payload: object, auth = AUTH) => request(app).post('/api/v2/posts').set('Authorization', auth).send(payload);
  const stored = async () => (await request(app).get('/api/v2/posts').expect(200)).body.items as { _id: string }[];
  return { publish, send, stored };
}

describe('POST /api/v2/posts with clientRequestId', () => {
  it('answers 201 first and 200 with the same post after that, and publishes once', async () => {
    const { publish, send, stored } = setup();
    const clientRequestId = crypto.randomUUID();
    const first = await send(body({ clientRequestId })).expect(201);
    // A retry uploads the image again, so its address differs.
    const second = await send(body({ clientRequestId })).expect(200);
    expect(second.body).toEqual(first.body);
    expect(await stored()).toHaveLength(1);
    expect(publish).toHaveBeenCalledTimes(1);
    expect(publish).toHaveBeenCalledWith('posts', 'post.created', expect.objectContaining({ _id: first.body._id, clientRequestId }));
  });

  it('leaves publishing to the change stream while that runs', async () => {
    const { publish, send } = setup(true);
    await send(body()).expect(201);
    expect(publish).not.toHaveBeenCalled();
  });

  it('10 identical requests at once: one 201, nine 200, one post, one event', async () => {
    const { publish, send, stored } = setup();
    const payload = body({ clientRequestId: crypto.randomUUID() });
    const answers = await Promise.all(Array.from({ length: 10 }, () => send(payload)));
    expect(answers.map((r) => r.status).sort()).toEqual([...Array<number>(9).fill(200), 201]);
    expect(new Set(answers.map((r) => r.body._id)).size).toBe(1);
    expect(await stored()).toHaveLength(1);
    expect(publish).toHaveBeenCalledTimes(1);
  });

  it("refuses another author's id with 409 and shows nothing of that post", async () => {
    const { publish, send, stored } = setup();
    const clientRequestId = crypto.randomUUID();
    const first = await send(body({ clientRequestId, caption: 'private wording' })).expect(201);
    const res = await send(body({ clientRequestId, mediaUrl: image(OTHER_UID) }), OTHER_AUTH).expect(409);
    expect(Object.keys(res.body)).toEqual(['error']);
    expect(res.text).not.toContain('private wording');
    expect(res.text).not.toContain(first.body._id);
    expect(await stored()).toHaveLength(1);
    expect(publish).toHaveBeenCalledTimes(1);
  });

  it('still serves clients that send no id, and refuses a malformed one', async () => {
    const { send, stored } = setup();
    const old = await send(body()).expect(201);
    expect(old.body).not.toHaveProperty('clientRequestId');
    await send(body()).expect(201);
    expect(await stored()).toHaveLength(2);
    await send(body({ clientRequestId: 'temp-1' })).expect(400);
  });
});
