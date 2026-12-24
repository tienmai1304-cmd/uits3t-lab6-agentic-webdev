import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, createDossier, getDossier, listDossiers } from './api';
import { dossier, stubFetch } from './testing';

afterEach(() => vi.unstubAllGlobals());

describe('pulse api client', () => {
  it('parses responses and refuses payloads that break the contract', async () => {
    stubFetch({ 'GET /api/v2/pulse/dossiers': () => ({ body: { items: [dossier()], total: 1 } }) });
    expect((await listDossiers()).items[0]?.title).toBe('Round 12 comparison');
    stubFetch({ [`GET /api/v2/pulse/dossiers/${dossier()._id}`]: () => ({ body: dossier({ petitionCount: -1 }) }) });
    await expect(getDossier(dossier()._id)).rejects.toThrow();
  });

  it('refuses evidence links that are not http(s)', async () => {
    const evil = dossier({ evidence: [{ id: 'e', kind: 'statement', label: 'x', note: 'x', sourceUrl: 'javascript:alert(1)' }] });
    stubFetch({ [`GET /api/v2/pulse/dossiers/${evil._id}`]: () => ({ body: evil }) });
    await expect(getDossier(evil._id)).rejects.toThrow();
  });

  it('sends the bearer token and surfaces the server message', async () => {
    const fetchMock = stubFetch({ 'POST /api/v2/pulse/dossiers': () => ({ status: 401, body: { error: 'Missing bearer token' } }) });
    const err = await createDossier('tok', { title: 'Title', summary: 'Summary text', tags: [], evidence: [], petitionGoal: 100 }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 401, message: 'Missing bearer token' });
    expect(fetchMock.mock.calls[0]?.[1]?.headers).toMatchObject({ Authorization: 'Bearer tok' });
  });

  it('explains network failures in plain words', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))));
    await expect(listDossiers()).rejects.toThrow('did not answer');
  });
});
