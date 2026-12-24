import mongoose from 'mongoose';
import { DossierModel, SignatureModel, type DossierShape } from './model.js';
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

/** E11000: a unique index refused the write. */
const isDuplicateKey = (err: unknown) => (err as { code?: unknown } | null)?.code === 11000;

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
      const removed = (await DossierModel.deleteOne({ _id: id })).deletedCount === 1;
      await SignatureModel.deleteMany({ dossierId: id });
      return removed;
    },
    async hasSigned(dossierId, uid) {
      return (await SignatureModel.exists({ dossierId, uid })) !== null;
    },
    /**
     * Signature insert and `$inc` commit together, so a crash between them cannot
     * leave a signature that was never counted. Needs a replica set (Atlas always is one).
     */
    async sign({ dossierId, uid, clientRequestId }) {
      if (!(await DossierModel.exists({ _id: dossierId }))) return { kind: 'not-found' };
      try {
        const petitionCount = await mongoose.connection.transaction(async (session) => {
          await SignatureModel.create([{ dossierId, uid, clientRequestId }], { session });
          const doc = await DossierModel.findByIdAndUpdate(
            dossierId,
            { $inc: { petitionCount: 1 } },
            // A signature is not an edit: updatedAt stays as it is.
            { session, returnDocument: 'after', timestamps: false },
          ).lean();
          if (!doc) throw new Error('Dossier deleted while it was being signed');
          return doc.petitionCount;
        });
        return { kind: 'signed', petitionCount };
      } catch (err) {
        if (!isDuplicateKey(err)) throw err;
        const [existing, doc] = await Promise.all([
          SignatureModel.findOne({ clientRequestId }).lean(),
          DossierModel.findById(dossierId).lean(),
        ]);
        if (existing && (String(existing.dossierId) !== dossierId || existing.uid !== uid)) return { kind: 'conflict' };
        return doc ? { kind: 'already-signed', petitionCount: doc.petitionCount } : { kind: 'not-found' };
      }
    },
  };
}
