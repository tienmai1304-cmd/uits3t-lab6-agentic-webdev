import mongoose, { Schema, type InferSchemaType, type Model } from 'mongoose';
import { DOSSIER_STATUS, EVIDENCE_KIND } from './schemas.js';

/** `id` is the client-visible evidence id, so Mongoose's own _id and id virtual are off. */
const EvidenceDocSchema = new Schema(
  {
    id: { type: String, required: true },
    kind: { type: String, enum: EVIDENCE_KIND, required: true },
    label: { type: String, required: true },
    note: { type: String, required: true },
    sourceUrl: { type: String },
  },
  { _id: false, id: false },
);

const DossierDocSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 120 },
    summary: { type: String, required: true, trim: true, maxlength: 600 },
    status: { type: String, enum: DOSSIER_STATUS, default: 'collecting', required: true },
    tags: { type: [String], default: [] },
    evidence: { type: [EvidenceDocSchema], default: [] },
    petitionGoal: { type: Number, required: true },
    petitionCount: { type: Number, default: 0, required: true },
    authorUid: { type: String, required: true, index: true },
  },
  { timestamps: true, collection: 'pulse_dossiers' },
);
DossierDocSchema.index({ createdAt: -1, _id: -1 });
DossierDocSchema.index({ status: 1, createdAt: -1, _id: -1 });

export type DossierShape = InferSchemaType<typeof DossierDocSchema>;

export const DossierModel: Model<DossierShape> =
  (mongoose.models.PulseDossier as Model<DossierShape> | undefined) ??
  mongoose.model<DossierShape>('PulseDossier', DossierDocSchema);

/** One row per signature. The unique indexes, not application checks, are what make signing idempotent. */
const SignatureDocSchema = new Schema(
  {
    dossierId: { type: Schema.Types.ObjectId, required: true },
    uid: { type: String, required: true },
    clientRequestId: { type: String, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: 'pulse_signatures' },
);
SignatureDocSchema.index({ clientRequestId: 1 }, { unique: true });
SignatureDocSchema.index({ dossierId: 1, uid: 1 }, { unique: true });

type SignatureShape = InferSchemaType<typeof SignatureDocSchema>;

export const SignatureModel: Model<SignatureShape> =
  (mongoose.models.PulseSignature as Model<SignatureShape> | undefined) ??
  mongoose.model<SignatureShape>('PulseSignature', SignatureDocSchema);

/** Waits for the unique indexes: until they exist, a double click could count twice. */
export async function preparePulseIndexes(): Promise<void> {
  await Promise.all([DossierModel.init(), SignatureModel.init()]);
}
