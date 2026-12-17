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
