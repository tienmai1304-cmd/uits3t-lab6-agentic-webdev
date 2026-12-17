import { DossierModel, type DossierShape } from './model.js';
import type { DossierRepository } from './repository.js';
import type { DossierDTO } from './schemas.js';

type LeanDossier = DossierShape & { _id: unknown };

export function toDossierDTO(d: LeanDossier): DossierDTO {
  return {
    _id: String(d._id),
    title: d.title,
    summary: d.summary,
    status: d.status,
    tags: [...d.tags],
    evidence: d.evidence.map((e) => ({
      id: e.id,
      kind: e.kind,
      label: e.label,
      note: e.note,
      ...(e.sourceUrl ? { sourceUrl: e.sourceUrl } : {}),
    })),
    petitionGoal: d.petitionGoal,
    petitionCount: d.petitionCount,
    authorUid: d.authorUid,
    createdAt: new Date(d.createdAt).toISOString(),
    updatedAt: new Date(d.updatedAt).toISOString(),
  };
}

/** Ids reach this layer already validated by DossierId (24 hex), so no CastError is possible. */
export function createMongoDossiers(): DossierRepository {
  return {
    kind: 'mongo',
    async list({ status, limit }) {
      const filter = status ? { status } : {};
      const [docs, total] = await Promise.all([
        DossierModel.find(filter).sort({ createdAt: -1, _id: -1 }).limit(limit).lean(),
        DossierModel.countDocuments(filter),
      ]);
      return { items: docs.map(toDossierDTO), total };
    },
    async get(id) {
      const doc = await DossierModel.findById(id).lean();
      return doc ? toDossierDTO(doc) : null;
    },
    async create(authorUid, input) {
      const doc = await DossierModel.create({ ...input, authorUid });
      return toDossierDTO(doc.toObject());
    },
    async update(id, patch) {
      const doc = await DossierModel.findByIdAndUpdate(id, { $set: patch }, { returnDocument: 'after', runValidators: true }).lean();
      return doc ? toDossierDTO(doc) : null;
    },
    async remove(id) {
      return (await DossierModel.deleteOne({ _id: id })).deletedCount === 1;
    },
  };
}
