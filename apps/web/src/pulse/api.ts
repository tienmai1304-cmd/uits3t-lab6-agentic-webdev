import { z } from 'zod';
import {
  DossierListSchema,
  DossierSchema,
  PetitionUpdateSchema,
  PresignedSchema,
  ReelListSchema,
  ReelSchema,
  type Dossier,
  type DossierDraft,
  type DossierPatch,
  type DossierStatus,
  type PetitionUpdate,
  type Reel,
  type ReelDraft,
} from './schemas';

const BASE = '/api/v2/pulse';
const ErrorBody = z.object({ error: z.string() });

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  token?: string;
  body?: unknown;
  signal?: AbortSignal | undefined;
}

/** One place for auth headers and error mapping. Responses are still `unknown`: callers parse them. */
export async function pulseRequest(path: string, { method = 'GET', token, body, signal }: RequestOptions = {}): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      ...(signal ? { signal } : {}),
    });
  } catch (err) {
    if (signal?.aborted) throw err;
    throw new ApiError(0, 'The Pulse API did not answer. Check your connection and try again.');
  }
  const payload: unknown = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) {
    const parsed = ErrorBody.safeParse(payload);
    throw new ApiError(res.status, parsed.success ? parsed.data.error : `The Pulse API answered with HTTP ${res.status}.`);
  }
  return payload;
}

export async function listDossiers(filter: { status?: DossierStatus | undefined; limit?: number } = {}, signal?: AbortSignal) {
  const query = new URLSearchParams({ limit: String(filter.limit ?? 50), ...(filter.status ? { status: filter.status } : {}) });
  return DossierListSchema.parse(await pulseRequest(`/dossiers?${query}`, { signal }));
}

export async function getDossier(id: string, signal?: AbortSignal): Promise<Dossier> {
  return DossierSchema.parse(await pulseRequest(`/dossiers/${encodeURIComponent(id)}`, { signal }));
}

export async function createDossier(token: string, draft: DossierDraft): Promise<Dossier> {
  return DossierSchema.parse(await pulseRequest('/dossiers', { method: 'POST', token, body: draft }));
}

export async function updateDossier(token: string, id: string, patch: DossierPatch): Promise<Dossier> {
  return DossierSchema.parse(await pulseRequest(`/dossiers/${encodeURIComponent(id)}`, { method: 'PATCH', token, body: patch }));
}

export async function deleteDossier(token: string, id: string): Promise<void> {
  await pulseRequest(`/dossiers/${encodeURIComponent(id)}`, { method: 'DELETE', token });
}

/** `clientRequestId` must stay the same when one click is retried: the server counts it once. */
export async function signPetition(token: string, dossierId: string, clientRequestId: string, signal?: AbortSignal): Promise<PetitionUpdate> {
  const path = `/dossiers/${encodeURIComponent(dossierId)}/petition`;
  return PetitionUpdateSchema.parse(await pulseRequest(path, { method: 'POST', token, body: { clientRequestId }, signal }));
}

export async function hasSignedPetition(token: string, dossierId: string, signal?: AbortSignal): Promise<boolean> {
  const payload = await pulseRequest(`/dossiers/${encodeURIComponent(dossierId)}/petition`, { token, signal });
  return z.object({ signed: z.boolean() }).parse(payload).signed;
}

export async function listReels(filter: { dossierId?: string } = {}, signal?: AbortSignal): Promise<Reel[]> {
  const query = new URLSearchParams(filter.dossierId ? { dossierId: filter.dossierId } : {});
  return ReelListSchema.parse(await pulseRequest(`/reels?${query}`, { signal })).items;
}

export async function requestReelUpload(token: string, size: number, signal?: AbortSignal) {
  return PresignedSchema.parse(await pulseRequest('/reels/sign', { method: 'POST', token, body: { mimeType: 'video/mp4', size }, signal }));
}

export async function createReel(token: string, reel: ReelDraft & { key: string }, signal?: AbortSignal): Promise<Reel> {
  return ReelSchema.parse(await pulseRequest('/reels', { method: 'POST', token, body: reel, signal }));
}
