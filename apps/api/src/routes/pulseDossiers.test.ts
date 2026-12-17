import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { SEED_DOSSIERS } from '../pulse/seed.js';
import { AUTH, OTHER_AUTH, TEST_UID, testApp } from '../test/testApp.js';

const BASE = '/api/v2/pulse/dossiers';
const SEED_ID = SEED_DOSSIERS[0]!._id;
const VERIFIED_ID = SEED_DOSSIERS[1]!._id;
const body = { title: 'Community recording', summary: 'Recorded from the stands, original file attached.' };

describe('dossier CRUD', () => {
  it('lists and reads without signing in', async () => {
    const app = testApp();
    const list = await request(app).get(`${BASE}?status=verified`).expect(200);
    expect(list.body).toMatchObject({ total: 1, items: [{ _id: VERIFIED_ID }] });
    const one = await request(app).get(`${BASE}/${SEED_ID}`).expect(200);
    expect(one.body.evidence).toHaveLength(3);
  });

  it('400 for malformed ids and filters, 404 for unknown ids', async () => {
    const app = testApp();
    await request(app).get(`${BASE}/not-an-id`).expect(400);
    await request(app).get(`${BASE}?status=guilty`).expect(400);
    await request(app).get(`${BASE}/ffffffffffffffffffffffff`).expect(404);
  });

  it('author can create, edit and delete', async () => {
    const app = testApp();
    const created = await request(app).post(BASE).set('Authorization', AUTH).send(body).expect(201);
    expect(created.body).toMatchObject({ authorUid: TEST_UID, status: 'collecting', petitionCount: 0 });
    const url = `${BASE}/${created.body._id}`;
    const patched = await request(app).patch(url).set('Authorization', AUTH).send({ status: 'under-review' }).expect(200);
    expect(patched.body).toMatchObject({ status: 'under-review', title: body.title });
    await request(app).delete(url).set('Authorization', AUTH).expect(204);
    await request(app).get(url).expect(404);
  });

  it('403 for anyone who is neither the author nor a moderator', async () => {
    const app = testApp();
    await request(app).patch(`${BASE}/${SEED_ID}`).set('Authorization', OTHER_AUTH).send({ title: 'Hijacked' }).expect(403);
    await request(app).delete(`${BASE}/${SEED_ID}`).set('Authorization', OTHER_AUTH).expect(403);
  });

  it('only a moderator can award "verified"', async () => {
    const app = testApp();
    const created = await request(app).post(BASE).set('Authorization', AUTH).send(body).expect(201);
    const url = `${BASE}/${created.body._id}`;
    await request(app).patch(url).set('Authorization', AUTH).send({ status: 'verified' }).expect(403);

    const moderated = testApp({ moderatorUids: [TEST_UID] });
    const res = await request(moderated).patch(`${BASE}/${SEED_ID}`).set('Authorization', AUTH).send({ status: 'verified' }).expect(200);
    expect(res.body.status).toBe('verified');
  });

  it('a verified dossier goes back to review when its author edits it', async () => {
    const { createMemoryDossiers } = await import('../pulse/repository.js');
    const dossiers = createMemoryDossiers({ seed: [{ ...SEED_DOSSIERS[1]!, authorUid: TEST_UID }] });
    const res = await request(testApp({ dossiers }))
      .patch(`${BASE}/${VERIFIED_ID}`)
      .set('Authorization', AUTH)
      .send({ summary: 'Rewritten after it was verified.', status: 'verified' })
      .expect(200);
    expect(res.body.status).toBe('under-review');
  });

  it('400 when the body tries to set server-owned fields', async () => {
    const res = await request(testApp()).post(BASE).set('Authorization', AUTH).send({ ...body, petitionCount: 999 });
    expect(res.status).toBe(400);
  });
});
