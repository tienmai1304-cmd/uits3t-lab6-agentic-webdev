import { afterEach, describe, expect, it, vi } from 'vitest';
import { createPost, requestSignature, validateFile } from './mediaApi';

const file = (type: string, size: number) => new File([new Uint8Array(size)], 'x', { type });

describe('mediaApi', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('validates MIME and 5MB ceiling on the client', () => {
    expect(validateFile(file('image/png', 10))).toBeNull();
    expect(validateFile(file('image/gif', 10))).toMatch(/JPEG, PNG or WebP/);
    expect(validateFile(file('image/png', 5 * 1024 * 1024 + 1))).toMatch(/5MB/);
  });

  it('sends only metadata plus Bearer token and parses the signed response', async () => {
    const body = { uploadUrl: 'https://b/put', publicUrl: 'https://cdn/x.png', key: 'x', expiresIn: 120, headers: {} };
    const fetchMock = vi.fn().mockResolvedValue(Response.json(body));
    vi.stubGlobal('fetch', fetchMock);
    const out = await requestSignature('tok', file('image/png', 3));
    const init = fetchMock.mock.calls[0]![1] as RequestInit;
    expect(JSON.parse(String(init.body))).toEqual({ mimeType: 'image/png', size: 3 });
    expect(new Headers(init.headers).get('authorization')).toBe('Bearer tok');
    expect(out.publicUrl).toBe('https://cdn/x.png');
  });

  it('sends clientRequestId with a post and leaves it out when there is none', async () => {
    const saved = { _id: '1', authorUid: 'u', username: 'fan', caption: 'c', mediaUrl: 'https://cdn/x.png', createdAt: '2026-12-01T09:00:00.000Z' };
    const fetchMock = vi.fn(async () => Response.json(saved));
    vi.stubGlobal('fetch', fetchMock);
    const input = { caption: 'c', mediaUrl: 'https://cdn/x.png', username: 'fan' };
    const clientRequestId = crypto.randomUUID();
    await createPost('tok', { ...input, clientRequestId });
    await createPost('tok', { ...input, clientRequestId: undefined });
    const bodies = fetchMock.mock.calls.map((c) => JSON.parse(String((c as unknown as [string, RequestInit])[1].body)));
    expect(bodies).toEqual([{ ...input, clientRequestId }, input]);
  });

  it('tells a refusal, an outage and a lost connection apart by status', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ error: 'nope' }, { status: 409 })));
    await expect(requestSignature('t', file('image/png', 1))).rejects.toMatchObject({ status: 409 });
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(requestSignature('t', file('image/png', 1))).rejects.toMatchObject({ status: 0 });
  });

  it('surfaces the server error on 401', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ error: 'Missing bearer token' }, { status: 401 })));
    await expect(requestSignature('t', file('image/png', 1))).rejects.toThrow('Missing bearer token');
  });
});
