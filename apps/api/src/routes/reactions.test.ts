import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createMemoryRepository } from '../posts/repository.js';
import { AUTH, TEST_UID, testApp } from '../test/testApp.js';

const MEDIA = 'http://127.0.0.1:4000/dev-bucket/evidence/x.png';

async function withPost() {
  const posts = createMemoryRepository();
  const post = await posts.create('author', { username: 'fan', caption: 'c', mediaUrl: MEDIA });
  return { app: testApp({ posts }), id: post._id };
}

describe('PATCH /api/v2/posts/:id/verify and /like', () => {
  it('verifies and un-verifies idempotently for the signed-in user', async () => {
    const { app, id } = await withPost();
    const on = await request(app).patch(`/api/v2/posts/${id}/verify`).set('Authorization', AUTH).send({ verified: true }).expect(200);
    expect(on.body.verifiedBy).toEqual([TEST_UID]);
    const again = await request(app).patch(`/api/v2/posts/${id}/verify`).set('Authorization', AUTH).send({ verified: true }).expect(200);
    expect(again.body.verifiedBy).toEqual([TEST_UID]);
    const off = await request(app).patch(`/api/v2/posts/${id}/verify`).set('Authorization', AUTH).send({ verified: false }).expect(200);
    expect(off.body.verifiedBy).toEqual([]);
  });

  it('likes are stored separately from verifications', async () => {
    const { app, id } = await withPost();
    const res = await request(app).patch(`/api/v2/posts/${id}/like`).set('Authorization', AUTH).send({ liked: true }).expect(200);
    expect(res.body).toMatchObject({ likedBy: [TEST_UID], verifiedBy: [] });
    const feed = await request(app).get('/api/v2/posts').expect(200);
    expect(feed.body.items[0].likedBy).toEqual([TEST_UID]);
  });

  it('400 on a body that is not an absolute boolean, 404 on unknown posts', async () => {
    const { app, id } = await withPost();
    await request(app).patch(`/api/v2/posts/${id}/verify`).set('Authorization', AUTH).send({ verified: 'yes' }).expect(400);
    await request(app).patch(`/api/v2/posts/${id}/verify`).set('Authorization', AUTH).send({ verified: true, uid: 'x' }).expect(400);
    await request(app).patch('/api/v2/posts/missing/verify').set('Authorization', AUTH).send({ verified: true }).expect(404);
  });
});
