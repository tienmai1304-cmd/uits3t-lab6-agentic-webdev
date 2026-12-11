import { afterEach, describe, expect, it, vi } from 'vitest';
import { postFormData } from './http';

describe('postFormData', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('sends native FormData and never sets a manual Content-Type', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 201 }));
    vi.stubGlobal('fetch', fetchMock);
    const fd = new FormData();
    fd.append('caption', 'hello');
    await postFormData('/api/v2/evidence', fd);
    const init = fetchMock.mock.calls[0]![1] as RequestInit;
    expect(init.body).toBeInstanceOf(FormData);
    expect(new Headers(init.headers).has('content-type')).toBe(false);
  });

  it('throws on non-2xx instead of silently parsing an error body', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('nope', { status: 500 })));
    await expect(postFormData('/x', new FormData())).rejects.toThrow('HTTP 500');
  });
});
