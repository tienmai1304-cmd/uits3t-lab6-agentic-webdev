import { z } from 'zod';

/** Client copy of the /api/v2/pulse contract (apps/api/src/pulse/schemas.ts). Every response is parsed. */
export const DossierId = z.string().regex(/^[0-9a-f]{24}$/, 'Invalid dossier id');

export const DOSSIER_STATUS = ['collecting', 'under-review', 'verified'] as const;
export type DossierStatus = (typeof DOSSIER_STATUS)[number];
export const STATUS_LABEL: Record<DossierStatus, string> = {
  collecting: 'Collecting evidence',
  'under-review': 'Under review',
  verified: 'Verified',
};

export const EVIDENCE_KIND = ['handcam', 'telemetry', 'server-log', 'statement'] as const;
export type EvidenceKind = (typeof EVIDENCE_KIND)[number];
export const KIND_LABEL: Record<EvidenceKind, string> = {
  handcam: 'Handcam',
  telemetry: 'Telemetry',
  'server-log': 'Server log',
  statement: 'Statement',
};

export const EvidenceSchema = z.object({
  id: z.string().min(1).max(40),
  kind: z.enum(EVIDENCE_KIND),
  label: z.string().trim().min(1, 'Give this item a name').max(120),
  note: z.string().trim().min(1, 'Say what this item shows').max(500),
  // http(s) only: the value becomes an href.
  sourceUrl: z.url({ protocol: /^https?$/, error: 'Use a full https:// address' }).max(500).optional(),
});
export type Evidence = z.infer<typeof EvidenceSchema>;

export const DossierSchema = z.object({
  _id: DossierId,
  title: z.string(),
  summary: z.string(),
  status: z.enum(DOSSIER_STATUS),
  tags: z.array(z.string()),
  evidence: z.array(EvidenceSchema),
  petitionGoal: z.number().int().positive(),
  petitionCount: z.number().int().min(0),
  authorUid: z.string(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type Dossier = z.infer<typeof DossierSchema>;

export const DossierListSchema = z.object({ items: z.array(DossierSchema), total: z.number().int().min(0) });
export type DossierList = z.infer<typeof DossierListSchema>;

export const DossierDraftSchema = z.object({
  title: z.string().trim().min(5, 'Use at least 5 characters').max(120),
  summary: z.string().trim().min(10, 'Use at least 10 characters').max(600),
  tags: z.array(z.string().trim().min(1).max(24, 'Keep each tag under 25 characters')).max(6, 'Use 6 tags or fewer'),
  evidence: z.array(EvidenceSchema).max(20),
  petitionGoal: z.number({ error: 'Enter a number' }).int('Enter a whole number').min(10, 'Use 10 or more').max(1_000_000),
});
export type DossierDraft = z.infer<typeof DossierDraftSchema>;
export type DossierPatch = Partial<DossierDraft> & { status?: DossierStatus };

/** [time in ms, horizontal offset °, vertical offset °, 1 when a shot was fired]. */
const Sample = z.tuple([z.number().min(0), z.number().min(-90).max(90), z.number().min(-90).max(90), z.literal([0, 1])]);
export type Sample = z.infer<typeof Sample>;
export const TelemetrySchema = z.object({
  weapon: z.string().trim().min(1).max(40),
  samples: z
    .array(Sample)
    .min(2, 'Telemetry needs at least two samples')
    .max(1800, 'Telemetry can hold 1800 samples (30 s at 60 Hz)')
    .refine((list) => list.every((s, i) => i === 0 || s[0] > list[i - 1]![0]), 'Sample times must increase'),
});
export type Telemetry = z.infer<typeof TelemetrySchema>;

export const ReelSchema = z.object({
  _id: DossierId,
  title: z.string(),
  dossierId: DossierId.nullable(),
  // A CDN address, or a path on this site for the bundled demo clip ("//host" is not a path).
  sources: z.array(z.object({ src: z.string().regex(/^(https?:\/\/|\/(?!\/))/), type: z.string() })).min(1),
  captionsVtt: z.string(),
  telemetry: TelemetrySchema.nullable(),
  authorUid: z.string(),
  createdAt: z.iso.datetime(),
});
export type Reel = z.infer<typeof ReelSchema>;
export const ReelListSchema = z.object({ items: z.array(ReelSchema) });

export const CAPTIONS_TEMPLATE = 'WEBVTT\n\n00:00.000 --> 00:05.000\n[No speech. Mouse clicks only.]\n';
export const ReelDraftSchema = z.object({
  title: z.string().trim().min(3, 'Use at least 3 characters').max(120),
  captionsVtt: z
    .string()
    .max(20_000, 'Captions can be up to 20,000 characters')
    .regex(/^\uFEFF?WEBVTT(?:[ \t].*)?\r?\n/, 'Captions must start with the line WEBVTT')
    .refine((vtt) => vtt.includes('-->'), 'Add at least one caption with a start and end time'),
  dossierId: DossierId.optional(),
  telemetry: TelemetrySchema.optional(),
});
export type ReelDraft = z.infer<typeof ReelDraftSchema>;

export const PetitionUpdateSchema = z.object({ dossierId: DossierId, petitionCount: z.number().int().min(0) });
export type PetitionUpdate = z.infer<typeof PetitionUpdateSchema>;

/** What a browser gets back from any presigned upload endpoint. */
export const PresignedSchema = z.object({
  uploadUrl: z.url({ protocol: /^https?$/ }),
  key: z.string(),
  headers: z.record(z.string(), z.string()),
  /** Present when storage expects a multipart POST (Cloudinary). */
  fields: z.record(z.string(), z.string()).optional(),
});
