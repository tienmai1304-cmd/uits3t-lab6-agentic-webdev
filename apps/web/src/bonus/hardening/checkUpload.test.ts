import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkUpload, describeCheck } from './checkUpload';

const file = new File(['x'], 'a.png', { type: 'image/png' });
const answer = (status: number, body: string) => vi.stubGlobal('fetch', vi.fn(async () => new Response(body, { status })));
afterEach(() => vi.unstubAllGlobals());

describe('checkUpload', () => {
  it('sends the file with the token and reports the detected type', async () => {
    answer(201, JSON.stringify({ ok: true, detected: 'image/png', bytes: 1 }));
    expect(await checkUpload('t', file)).toEqual({ kind: 'accepted', detected: 'image/png', bytes: 1 });
    const [url, init] = vi.mocked(fetch).mock.calls[0]!;
    expect(url).toBe('/api/v2/avatar');
    expect(init!.headers).toEqual({ Authorization: 'Bearer t' });
    expect((init!.body as FormData).get('avatar')).toBeInstanceOf(File);
  });

  it('passes on the reason of a refusal', async () => {
    answer(400, JSON.stringify({ error: 'GIF images are not allowed.' }));
    expect(await checkUpload('t', file)).toEqual({ kind: 'refused', reason: 'GIF images are not allowed.' });
  });

  it('asks nothing of the API without a token or above 5 MB', async () => {
    answer(201, '{}');
    expect(await checkUpload(null, file)).toEqual({ kind: 'signed-out' });
    const big = new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'big.png');
    expect(await checkUpload('t', big)).toEqual({ kind: 'too-large', bytes: 5 * 1024 * 1024 + 1 });
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([
    [401, '{"error":"Missing token"}', 'signed-out'],
    [413, '<html>', 'too-large'],
    [500, '', 'unreachable'],
    [502, '{"error":"Bad gateway"}', 'unreachable'],
    [200, '<!doctype html>', 'unreachable'],
    [404, '<!doctype html>', 'unreachable'],
  ])('HTTP %i with %s is %s', async (status, body, kind) => {
    answer(status, body);
    expect((await checkUpload('t', file)).kind).toBe(kind);
  });

  it('a failed connection is "not reachable", in words a visitor understands', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))));
    const result = await checkUpload('t', file);
    expect(describeCheck(result)).toMatch(/^The API is not reachable/);
  });
});
