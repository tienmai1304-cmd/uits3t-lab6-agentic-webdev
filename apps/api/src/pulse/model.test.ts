import { describe, expect, it } from 'vitest';
import { DossierModel, SignatureModel } from './model.js';
import { toDossierDTO } from './mongoRepository.js';
import { SEED_DOSSIERS } from './seed.js';

describe('PulseDossier model', () => {
  it('declares the indexes the list queries sort by', () => {
    const keys = DossierModel.schema.indexes().map(([k]) => k);
    expect(keys).toContainEqual({ createdAt: -1, _id: -1 });
    expect(keys).toContainEqual({ status: 1, createdAt: -1, _id: -1 });
  });

  it('makes signatures unique per request and per person', () => {
    const unique = SignatureModel.schema.indexes().filter(([, o]) => o.unique).map(([k]) => k);
    expect(unique).toEqual([{ clientRequestId: 1 }, { dossierId: 1, uid: 1 }]);
  });

  it('round-trips every seed dossier through a document', async () => {
    for (const seed of SEED_DOSSIERS) {
      const doc = new DossierModel(seed);
      await doc.validate();
      expect(toDossierDTO(doc.toObject())).toEqual(seed);
    }
  });

  it('refuses an unknown status', async () => {
    const doc = new DossierModel({ ...SEED_DOSSIERS[0], status: 'guilty' });
    await expect(doc.validate()).rejects.toThrow(/status/);
  });
});
