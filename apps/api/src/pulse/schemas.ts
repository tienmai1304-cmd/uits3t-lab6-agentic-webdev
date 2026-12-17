import { z } from 'zod';

/** 24 hex characters: valid as a Mongo ObjectId and used as-is by the in-memory repository. */
export const DossierId = z.string().regex(/^[0-9a-f]{24}$/, 'Invalid dossier id');
export const IdParam = z.object({ id: DossierId });

/** Evidence links are rendered as <a href>, so only http(s) is accepted (never javascript: or data:). */
export const HttpUrl = z.url({ protocol: /^https?$/ }).max(500);

export const DOSSIER_STATUS = ['collecting', 'under-review', 'verified'] as const;
export const DossierStatus = z.enum(DOSSIER_STATUS);
export type DossierStatus = z.infer<typeof DossierStatus>;

export const EVIDENCE_KIND = ['handcam', 'telemetry', 'server-log', 'statement'] as const;

export const EvidenceSchema = z.object({
  id: z.string().min(1).max(40),
  kind: z.enum(EVIDENCE_KIND),
  label: z.string().trim().min(1).max(120),
  note: z.string().trim().min(1).max(500),
  sourceUrl: HttpUrl.optional(),
});
export type Evidence = z.infer<typeof EvidenceSchema>;

const EvidenceList = z
  .array(EvidenceSchema)
  .max(20)
  .refine((list) => new Set(list.map((e) => e.id)).size === list.length, 'Evidence ids must be unique');

const editable = {
  title: z.string().trim().min(5).max(120),
  summary: z.string().trim().min(10).max(600),
  tags: z.array(z.string().trim().min(1).max(24)).max(6),
  evidence: EvidenceList,
  petitionGoal: z.number().int().min(10).max(1_000_000),
};

/** POST body. Status, author and petition count are decided by the server, so they are rejected here. */
export const CreateDossierSchema = z.strictObject({
  ...editable,
  tags: editable.tags.default([]),
  evidence: editable.evidence.default([]),
  petitionGoal: editable.petitionGoal.default(1000),
});
export type CreateDossierInput = z.infer<typeof CreateDossierSchema>;

/** PATCH body: any subset of the editable fields plus the review status. */
export const UpdateDossierSchema = z
  .strictObject({ ...editable, status: DossierStatus })
  .partial()
  .refine((patch) => Object.keys(patch).length > 0, 'Nothing to update');
export type UpdateDossierInput = z.infer<typeof UpdateDossierSchema>;

export const ListDossiersQuery = z.object({
  status: DossierStatus.optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type ListDossiersOptions = z.infer<typeof ListDossiersQuery>;

export interface DossierDTO {
  _id: string;
  title: string;
  summary: string;
  status: DossierStatus;
  tags: string[];
  evidence: Evidence[];
  petitionGoal: number;
  petitionCount: number;
  authorUid: string;
  createdAt: string;
  updatedAt: string;
}
