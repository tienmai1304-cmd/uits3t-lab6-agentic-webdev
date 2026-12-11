import { afterEach, describe, expect, it, vi } from 'vitest';
import { requestSignature, validateFile } from './mediaApi';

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

  it('surfaces the server error on 401', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ error: 'Missing bearer token' }, { status: 401 })));
    await expect(requestSignature('t', file('image/png', 1))).rejects.toThrow('Missing bearer token');
  });
});
