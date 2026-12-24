import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPusherPublisher } from '../realtime/publisher.js';
import { broadcastPetitionChanges } from './changeStream.js';
import { DossierModel, preparePulseIndexes, SignatureModel } from './model.js';
import { createMongoDossiers } from './mongoRepository.js';
import { CreateDossierSchema } from './schemas.js';

/**
 * Runs against a real replica set (transactions and change streams need one):
 *   MONGODB_TEST_URI=mongodb://127.0.0.1:27017/pulse_test?replicaSet=rs0 npx vitest run apps/api/src/pulse
 * CI starts one in a container. Without the variable the suite is skipped.
 */
const uri = process.env.MONGODB_TEST_URI;
const draft = CreateDossierSchema.parse({ title: 'Integration dossier', summary: 'Stored in a real database.' });

describe.skipIf(!uri)('Pulse on MongoDB', () => {
  const repo = createMongoDossiers();

  beforeAll(async () => {
    await mongoose.connect(uri!);
    // The suite deletes data, so refuse anything that is not clearly a test database.
    if (!mongoose.connection.name.includes('test')) throw new Error('MONGODB_TEST_URI must name a *test* database');
    await preparePulseIndexes();
  }, 30_000);
  beforeEach(async () => {
    await Promise.all([DossierModel.deleteMany({}), SignatureModel.deleteMany({})]);
  });
  afterAll(() => mongoose.disconnect());

  it('creates, filters, updates and removes dossiers', async () => {
    const a = await repo.create('u1', draft);
    await repo.create('u1', { ...draft, title: 'Second dossier' });
    await repo.update(a._id, { status: 'under-review' });
    expect(await repo.list({ limit: 20, status: 'under-review' })).toMatchObject({ total: 1, items: [{ _id: a._id }] });
    expect((await repo.list({ limit: 1 })).total).toBe(2);
    expect(await repo.remove(a._id)).toBe(true);
    expect(await repo.get(a._id)).toBeNull();
  });

  it('10 concurrent identical requests: one row, one increment', async () => {
    const { _id } = await repo.create('author', draft);
    const request = { dossierId: _id, uid: 'fan', clientRequestId: crypto.randomUUID() };
    const outcomes = await Promise.all(Array.from({ length: 10 }, () => repo.sign(request)));
    expect(outcomes.filter((o) => o.kind === 'signed')).toHaveLength(1);
    expect(outcomes.filter((o) => o.kind === 'already-signed')).toHaveLength(9);
    expect(await SignatureModel.countDocuments({ dossierId: _id })).toBe(1);
    expect((await repo.get(_id))?.petitionCount).toBe(1);
  });

  it('20 different people signing at once are all counted', async () => {
    const { _id, updatedAt } = await repo.create('author', draft);
    await Promise.all(
      Array.from({ length: 20 }, (_, i) => repo.sign({ dossierId: _id, uid: `fan-${i}`, clientRequestId: crypto.randomUUID() })),
    );
    const stored = await repo.get(_id);
    expect(stored?.petitionCount).toBe(20);
    expect(stored?.updatedAt).toBe(updatedAt);
  }, 20_000);

  it('detects a reused request id and cleans up signatures with the dossier', async () => {
    const [a, b] = [await repo.create('author', draft), await repo.create('author', draft)];
    const clientRequestId = crypto.randomUUID();
    await repo.sign({ dossierId: a._id, uid: 'fan', clientRequestId });
    expect(await repo.sign({ dossierId: b._id, uid: 'fan', clientRequestId })).toEqual({ kind: 'conflict' });
    expect(await repo.hasSigned(a._id, 'fan')).toBe(true);
    await repo.remove(a._id);
    expect(await repo.hasSigned(a._id, 'fan')).toBe(false);
  });

  it('a signature reaches Pusher through the change stream', async () => {
    const { _id } = await repo.create('author', draft);
    const trigger = vi.fn(async () => ({}));
    const broadcast = broadcastPetitionChanges(createPusherPublisher({ trigger }));
    try {
      await vi.waitFor(
        async () => {
          // The stream opens asynchronously: sign until the first event arrives.
          await repo.sign({ dossierId: _id, uid: crypto.randomUUID(), clientRequestId: crypto.randomUUID() });
          expect(trigger).toHaveBeenCalledWith('pulse', 'petition.updated', { dossierId: _id, petitionCount: expect.any(Number) });
        },
        { timeout: 10_000, interval: 200 },
      );
    } finally {
      await broadcast.close();
    }
  }, 15_000);
});
