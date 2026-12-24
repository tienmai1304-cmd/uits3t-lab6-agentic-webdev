import { afterEach, describe, expect, it, vi } from 'vitest';
import { uploadWithProgress } from './uploadWithProgress';

class FakeXHR {
  static last: FakeXHR;
  status = 0;
  headers: Record<string, string> = {};
  upload: { onprogress?: (e: { lengthComputable: boolean; loaded: number; total: number }) => void } = {};
  onload?: () => void;
  onerror?: () => void;
  onabort?: () => void;
  method = '';
  url = '';
  body: unknown;
  constructor() {
    FakeXHR.last = this;
  }
  open(m: string, u: string) {
    this.method = m;
    this.url = u;
  }
  setRequestHeader(k: string, v: string) {
    this.headers[k] = v;
  }
  send(b: unknown) {
    this.body = b;
  }
  abort() {
    this.onabort?.();
  }
}

describe('uploadWithProgress', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('PUTs the file with signed headers and reports progress', async () => {
    vi.stubGlobal('XMLHttpRequest', FakeXHR);
    const progress = vi.fn();
    const file = new Blob(['x'], { type: 'image/png' });
    const p = uploadWithProgress('https://bucket/put', file, { 'Content-Type': 'image/png' }, progress);
    const xhr = FakeXHR.last;
    xhr.upload.onprogress?.({ lengthComputable: true, loaded: 50, total: 100 });
    xhr.status = 200;
    xhr.onload?.();
    await p;
    expect(xhr.method).toBe('PUT');
    expect(xhr.headers['Content-Type']).toBe('image/png');
    expect(xhr.body).toBe(file);
    expect(progress.mock.calls.map((c) => c[0])).toEqual([50, 100]);
  });

  it('POSTs a form with the signed fields and the file last, leaving Content-Type to the browser', async () => {
    vi.stubGlobal('XMLHttpRequest', FakeXHR);
    const file = new File(['x'], 'a.png', { type: 'image/png' });
    const fields = { api_key: '123', signature: 'abc' };
    const p = uploadWithProgress('https://api.cloudinary.com/v1_1/c/image/upload', file, {}, () => {}, undefined, fields);
    const xhr = FakeXHR.last;
    xhr.status = 200;
    xhr.onload?.();
    await p;
    expect(xhr.method).toBe('POST');
    expect(xhr.headers).toEqual({});
    const form = xhr.body as FormData;
    expect([...form.keys()]).toEqual(['api_key', 'signature', 'file']);
    expect(form.get('signature')).toBe('abc');
    expect((form.get('file') as File).name).toBe('a.png');
  });

  it('rejects when storage answers 403 (expired or tampered signature)', async () => {
    vi.stubGlobal('XMLHttpRequest', FakeXHR);
    const p = uploadWithProgress('https://bucket/put', new Blob(['x']), {}, () => {});
    FakeXHR.last.status = 403;
    FakeXHR.last.onload?.();
    await expect(p).rejects.toThrow('HTTP 403');
  });

  it('aborts through AbortSignal', async () => {
    vi.stubGlobal('XMLHttpRequest', FakeXHR);
    const ctrl = new AbortController();
    const p = uploadWithProgress('https://bucket/put', new Blob(['x']), {}, () => {}, ctrl.signal);
    ctrl.abort();
    await expect(p).rejects.toThrow('aborted');
  });
});
