import { randomBytes } from 'node:crypto';
import mongoose, { Schema, type InferSchemaType, type Model } from 'mongoose';
import { z } from 'zod';
import { DossierId } from './schemas.js';
import { TelemetrySchema, type Telemetry } from './telemetry.js';

/** Captions are required (WCAG 1.2.2): a silent clip still says so in one cue. */
const CaptionsVtt = z
  .string()
  .max(20_000)
  .regex(/^\uFEFF?WEBVTT(?:[ \t].*)?\r?\n/, 'Captions must be a WebVTT file that starts with "WEBVTT"')
  .refine((vtt) => vtt.includes('-->'), 'Captions need at least one cue');

/** The client sends the storage key it was given by /sign, never a URL. */
export const CreateReelSchema = z.strictObject({
  key: z.string().min(1).max(300),
  title: z.string().trim().min(3).max(120),
  dossierId: DossierId.optional(),
  captionsVtt: CaptionsVtt,
  telemetry: TelemetrySchema.optional(),
});
export type CreateReelInput = z.infer<typeof CreateReelSchema>;

export const ListReelsQuery = z.object({
  dossierId: DossierId.optional(),
  limit: z.coerce.number().int().min(1).max(20).default(10),
});
export type ListReelsOptions = z.infer<typeof ListReelsQuery>;

export interface ReelSource {
  /** Absolute CDN URL, or a path on the web origin for bundled demo clips. */
  src: string;
  type: string;
}

export interface ReelDTO {
  _id: string;
  title: string;
  dossierId: string | null;
  sources: ReelSource[];
  captionsVtt: string;
  telemetry: Telemetry | null;
  authorUid: string;
  createdAt: string;
}

export type NewReel = Pick<ReelDTO, 'title' | 'dossierId' | 'sources' | 'captionsVtt' | 'telemetry' | 'authorUid'>;

export interface ReelRepository {
  list(options: ListReelsOptions): Promise<{ items: ReelDTO[] }>;
  create(reel: NewReel): Promise<ReelDTO>;
}

export function createMemoryReels(options: { seed?: readonly ReelDTO[]; now?: () => Date } = {}): ReelRepository {
  const now = options.now ?? (() => new Date());
  const rows = [...structuredClone(options.seed ?? [])] as ReelDTO[];
  return {
    async list({ dossierId, limit }) {
      const items = rows
        .filter((r) => !dossierId || r.dossierId === dossierId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b._id.localeCompare(a._id))
        .slice(0, limit);
      return { items: structuredClone(items) };
    },
    async create(reel) {
      const row: ReelDTO = { ...reel, _id: randomBytes(12).toString('hex'), createdAt: now().toISOString() };
      rows.push(row);
      return structuredClone(row);
    },
  };
}

const ReelDocSchema = new Schema(
  {
    title: { type: String, required: true, maxlength: 120 },
    dossierId: { type: Schema.Types.ObjectId, default: null },
    sources: { type: [new Schema({ src: { type: String, required: true }, type: { type: String, required: true } }, { _id: false })], required: true },
    captionsVtt: { type: String, required: true },
    // Already validated by TelemetrySchema; Mixed keeps the compact tuples as they are.
    telemetry: { type: Schema.Types.Mixed, default: null },
    authorUid: { type: String, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: 'pulse_reels' },
);
ReelDocSchema.index({ createdAt: -1, _id: -1 });
ReelDocSchema.index({ dossierId: 1, createdAt: -1 });
type ReelShape = InferSchemaType<typeof ReelDocSchema>;

export const ReelModel: Model<ReelShape> =
  (mongoose.models.PulseReel as Model<ReelShape> | undefined) ?? mongoose.model<ReelShape>('PulseReel', ReelDocSchema);

function toReelDTO(d: ReelShape & { _id: unknown }): ReelDTO {
  return {
    _id: String(d._id),
    title: d.title,
    dossierId: d.dossierId ? String(d.dossierId) : null,
    sources: d.sources.map((s) => ({ src: s.src, type: s.type })),
    captionsVtt: d.captionsVtt,
    telemetry: (d.telemetry as Telemetry | null | undefined) ?? null,
    authorUid: d.authorUid,
    createdAt: new Date(d.createdAt).toISOString(),
  };
}

export function createMongoReels(): ReelRepository {
  return {
    async list({ dossierId, limit }) {
      const docs = await ReelModel.find(dossierId ? { dossierId } : {}).sort({ createdAt: -1, _id: -1 }).limit(limit).lean();
      return { items: docs.map(toReelDTO) };
    },
    async create(reel) {
      const doc = await ReelModel.create(reel);
      return toReelDTO(doc.toObject());
    },
  };
}
