import { randomBytes } from 'node:crypto';
import type { CreateDossierInput, DossierDTO, ListDossiersOptions, UpdateDossierInput } from './schemas.js';

export interface DossierList {
  items: DossierDTO[];
  /** Number of dossiers matching the filter, so the UI can say when the list is cut off. */
  total: number;
}

export interface DossierRepository {
  readonly kind: 'mongo' | 'memory';
  list(options: ListDossiersOptions): Promise<DossierList>;
  get(id: string): Promise<DossierDTO | null>;
  create(authorUid: string, input: CreateDossierInput): Promise<DossierDTO>;
  update(id: string, patch: UpdateDossierInput): Promise<DossierDTO | null>;
  remove(id: string): Promise<boolean>;
}

/** Newest first, id as the tie-breaker (same order as the Mongo index). */
const newestFirst = (a: DossierDTO, b: DossierDTO) => b.createdAt.localeCompare(a.createdAt) || b._id.localeCompare(a._id);

/** Demo mode and tests: same contract as Mongo, nothing is persisted. */
export function createMemoryDossiers(options: { seed?: readonly DossierDTO[]; now?: () => Date } = {}): DossierRepository {
  const now = options.now ?? (() => new Date());
  const rows = new Map<string, DossierDTO>((options.seed ?? []).map((d) => [d._id, structuredClone(d)]));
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
      return rows.delete(id);
    },
  };
}
