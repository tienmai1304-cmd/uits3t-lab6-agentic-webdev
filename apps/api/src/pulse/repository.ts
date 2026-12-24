import { randomBytes } from 'node:crypto';
import type { PetitionStore, SignatureInput } from './petition.js';
import type { CreateDossierInput, DossierDTO, ListDossiersOptions, UpdateDossierInput } from './schemas.js';

export interface DossierList {
  items: DossierDTO[];
  /** Number of dossiers matching the filter, so the UI can say when the list is cut off. */
  total: number;
}

export interface DossierRepository extends PetitionStore {
  readonly kind: 'mongo' | 'memory';
  list(options: ListDossiersOptions): Promise<DossierList>;
  get(id: string): Promise<DossierDTO | null>;
  create(authorUid: string, input: CreateDossierInput): Promise<DossierDTO>;
  update(id: string, patch: UpdateDossierInput): Promise<DossierDTO | null>;
  /** Also removes the dossier's signatures. */
  remove(id: string): Promise<boolean>;
}

/** Newest first, id as the tie-breaker (same order as the Mongo index). */
const newestFirst = (a: DossierDTO, b: DossierDTO) => b.createdAt.localeCompare(a.createdAt) || b._id.localeCompare(a._id);

/** Demo mode and tests: same contract as Mongo, nothing is persisted. */
export function createMemoryDossiers(options: { seed?: readonly DossierDTO[]; now?: () => Date } = {}): DossierRepository {
  const now = options.now ?? (() => new Date());
  const rows = new Map<string, DossierDTO>((options.seed ?? []).map((d) => [d._id, structuredClone(d)]));
  const signatures = new Map<string, SignatureInput>();
  const find = (dossierId: string, uid: string) =>
    [...signatures.values()].some((s) => s.dossierId === dossierId && s.uid === uid);
  return {
    kind: 'memory',
    async list({ status, limit }) {
      const matching = [...rows.values()].filter((d) => !status || d.status === status).sort(newestFirst);
      return { items: structuredClone(matching.slice(0, limit)), total: matching.length };
    },
    async get(id) {
      return structuredClone(rows.get(id)) ?? null;
    },
    async create(authorUid, input) {
      const at = now().toISOString();
      const dossier: DossierDTO = {
        ...input,
        _id: randomBytes(12).toString('hex'),
        status: 'collecting',
        petitionCount: 0,
        authorUid,
        createdAt: at,
        updatedAt: at,
      };
      rows.set(dossier._id, dossier);
      return structuredClone(dossier);
    },
    async update(id, patch) {
      const row = rows.get(id);
      if (!row) return null;
      Object.assign(row, patch, { updatedAt: now().toISOString() });
      return structuredClone(row);
    },
    async remove(id) {
      for (const [key, s] of signatures) if (s.dossierId === id) signatures.delete(key);
      return rows.delete(id);
    },
    async hasSigned(dossierId, uid) {
      return find(dossierId, uid);
    },
    // No await between the checks and the increment: one event-loop turn is atomic here.
    async sign({ dossierId, uid, clientRequestId }) {
      const row = rows.get(dossierId);
      if (!row) return { kind: 'not-found' };
      const same = signatures.get(clientRequestId);
      if (same && (same.dossierId !== dossierId || same.uid !== uid)) return { kind: 'conflict' };
      if (same || find(dossierId, uid)) return { kind: 'already-signed', petitionCount: row.petitionCount };
      signatures.set(clientRequestId, { dossierId, uid, clientRequestId });
      row.petitionCount += 1;
      return { kind: 'signed', petitionCount: row.petitionCount };
    },
  };
}
