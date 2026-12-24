import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { SEED_DOSSIERS } from '../pulse/seed.js';
import { createPusherPublisher } from '../realtime/publisher.js';
import { AUTH, OTHER_AUTH, testApp, type TestAppOverrides } from '../test/testApp.js';

const { _id: ID, petitionCount: START } = SEED_DOSSIERS[0]!;
const BASE = '/api/v2/pulse/dossiers';

function setup(overrides: TestAppOverrides = {}) {
  const trigger = vi.fn(async () => ({}));
  const app = testApp({ realtime: createPusherPublisher({ trigger }), ...overrides });
  const sign = (clientRequestId: string, auth = AUTH, id = ID) =>
    request(app).post(`${BASE}/${id}/petition`).set('Authorization', auth).send({ clientRequestId });
  return { app, trigger, sign };
}

describe('POST /dossiers/:id/petition', () => {
  it('counts a signature once and answers retries with the same count', async () => {
    const { app, sign } = setup();
    const id = crypto.randomUUID();
    const first = await sign(id).expect(201);
    expect(first.body).toEqual({ dossierId: ID, petitionCount: START + 1, signed: true });
    const retry = await sign(id).expect(200);
    expect(retry.body).toEqual(first.body);
    const stored = await request(app).get(`${BASE}/${ID}`);
    expect(stored.body.petitionCount).toBe(START + 1);
  });

  it('10 concurrent identical requests add exactly one signature', async () => {
    const { app, sign } = setup();
    const id = crypto.randomUUID();
    const statuses = (await Promise.all(Array.from({ length: 10 }, () => sign(id)))).map((r) => r.status);
    expect(statuses.filter((s) => s === 201)).toHaveLength(1);
    expect(statuses.filter((s) => s === 200)).toHaveLength(9);
    expect((await request(app).get(`${BASE}/${ID}`)).body.petitionCount).toBe(START + 1);
  });

  it('one person signs once even with a new request id; another person still counts', async () => {
    const { sign } = setup();
    await sign(crypto.randomUUID()).expect(201);
    expect((await sign(crypto.randomUUID()).expect(200)).body.petitionCount).toBe(START + 1);
    expect((await sign(crypto.randomUUID(), OTHER_AUTH).expect(201)).body.petitionCount).toBe(START + 2);
  });

  it('409 when a request id is reused for another dossier or by another person', async () => {
    const { sign } = setup();
    const id = crypto.randomUUID();
    await sign(id).expect(201);
    await sign(id, AUTH, SEED_DOSSIERS[1]!._id).expect(409);
    await sign(id, OTHER_AUTH).expect(409);
  });

  it('400 without a UUID and 404 for an unknown dossier', async () => {
    const { sign } = setup();
    await sign('not-a-uuid').expect(400);
    await sign(crypto.randomUUID(), AUTH, 'ffffffffffffffffffffffff').expect(404);
  });

  it('reports whether the caller has signed', async () => {
    const { app, sign } = setup();
    const status = () => request(app).get(`${BASE}/${ID}/petition`).set('Authorization', AUTH);
    expect((await status()).body).toEqual({ signed: false });
    await sign(crypto.randomUUID());
    expect((await status()).body).toEqual({ signed: true });
    await request(app).get(`${BASE}/${ID}/petition`).expect(401);
  });

  it('broadcasts new signatures only, and leaves it to the change stream when one is active', async () => {
    const { sign, trigger } = setup();
    const id = crypto.randomUUID();
    await sign(id);
    await sign(id);
    expect(trigger).toHaveBeenCalledTimes(1);
    expect(trigger).toHaveBeenCalledWith('pulse', 'petition.updated', { dossierId: ID, petitionCount: START + 1 });

    const streamed = setup({ changeStreamActive: () => true });
    await streamed.sign(crypto.randomUUID()).expect(201);
    expect(streamed.trigger).not.toHaveBeenCalled();
  });
});
