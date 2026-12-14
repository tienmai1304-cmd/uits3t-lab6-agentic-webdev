import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { AUTH, PNG, testApp } from '../test/testApp.js';

describe('POST /api/v2/media/sign', () => {
  it('401 without a bearer token', async () => {
    await request(testApp()).post('/api/v2/media/sign').send({ mimeType: 'image/png', size: 10 }).expect(401);
  });

  it('400 for payloads over 5MB', async () => {
    const res = await request(testApp())
      .post('/api/v2/media/sign')
      .set('Authorization', AUTH)
      .send({ mimeType: 'image/png', size: 5 * 1024 * 1024 + 1 });
    expect(res.status).toBe(400);
    expect(res.body.issues[0].path).toBe('size');
  });

  it('400 for a disallowed MIME type', async () => {
    await request(testApp())
      .post('/api/v2/media/sign')
      .set('Authorization', AUTH)
      .send({ mimeType: 'image/svg+xml', size: 10 })
      .expect(400);
  });

  it('full flow: sign → PUT to bucket → POST post → GET feed', async () => {
    const app = testApp();
    const signed = await request(app)
      .post('/api/v2/media/sign')
      .set('Authorization', AUTH)
      .send({ mimeType: 'image/png', size: PNG.length })
      .expect(200);
    expect(signed.body.expiresIn).toBe(120);
    expect(signed.body.key).toMatch(/^evidence\/demo-/);

    const put = new URL(signed.body.uploadUrl);
    await request(app).put(put.pathname + put.search).set('Content-Type', 'image/png').send(PNG).expect(200);

    const created = await request(app)
      .post('/api/v2/posts')
      .set('Authorization', AUTH)
      .send({ username: 'tien', caption: 'round 12', mediaUrl: signed.body.publicUrl })
      .expect(201);
    expect(created.body.authorUid).toMatch(/^demo-/);

    const feed = await request(app).get('/api/v2/posts').expect(200);
    expect(feed.body.items[0]._id).toBe(created.body._id);
  });
});
