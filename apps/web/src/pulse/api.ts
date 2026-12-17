import { z } from 'zod';
import { DossierListSchema, DossierSchema, type Dossier, type DossierDraft, type DossierPatch, type DossierStatus } from './schemas';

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
