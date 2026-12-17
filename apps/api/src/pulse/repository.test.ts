import { describe, expect, it } from 'vitest';
import { createMemoryDossiers } from './repository.js';
import { CreateDossierSchema, EvidenceSchema } from './schemas.js';
import { SEED_DOSSIERS } from './seed.js';

const input = CreateDossierSchema.parse({ title: 'A new dossier', summary: 'Something worth reviewing.' });

describe('memory dossier repository', () => {
  it('lists newest first with a status filter and the full total', async () => {
    const repo = createMemoryDossiers({ seed: SEED_DOSSIERS });
    const all = await repo.list({ limit: 2 });
    expect(all.items.map((d) => d._id.slice(-1))).toEqual(['1', '2']);
    expect(all.total).toBe(3);
    expect((await repo.list({ limit: 20, status: 'collecting' })).items).toHaveLength(1);
  });

  it('creates with server-owned defaults, updates and removes', async () => {
    let clock = 0;
    const repo = createMemoryDossiers({ now: () => new Date(clock) });
    const created = await repo.create('u1', input);
    expect(created).toMatchObject({ status: 'collecting', petitionCount: 0, authorUid: 'u1' });
    clock = 5000;
    const updated = await repo.update(created._id, { title: 'Renamed dossier' });
    expect(updated).toMatchObject({ title: 'Renamed dossier', summary: input.summary, updatedAt: '1970-01-01T00:00:05.000Z' });
    expect(await repo.remove(created._id)).toBe(true);
    expect(await repo.get(created._id)).toBeNull();
    expect(await repo.update(created._id, { title: 'Too late' })).toBeNull();
  });

  it('never hands out references to its own rows', async () => {
    const repo = createMemoryDossiers({ seed: SEED_DOSSIERS });
    const first = (await repo.get(SEED_DOSSIERS[0]!._id))!;
    first.title = 'mutated by a caller';
    expect((await repo.get(first._id))!.title).toBe(SEED_DOSSIERS[0]!.title);
  });
});

describe('seed', () => {
  it('matches the public contract', () => {
    for (const { title, summary, tags, evidence, petitionGoal } of SEED_DOSSIERS) {
      expect(CreateDossierSchema.safeParse({ title, summary, tags, evidence, petitionGoal }).success, title).toBe(true);
      evidence.forEach((e) => EvidenceSchema.parse(e));
    }
  });
});
