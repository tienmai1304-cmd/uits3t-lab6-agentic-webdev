import { afterEach, describe, expect, it, vi } from 'vitest';
import * as uploader from '../features/media/uploadWithProgress';
import { checkReelFile, publishReel, readTelemetryFile } from './publishReel';
import { reel, stubFetch } from './testing';

const mp4 = (type = 'video/mp4') => new File([new Uint8Array([0, 0, 0, 24]), 'ftypisom', new Uint8Array(16)], 'clip.mp4', { type });
const signal = new AbortController().signal;
const draft = { title: 'Clip', captionsVtt: reel().captionsVtt };

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('checkReelFile', () => {
  it('accepts MP4 and refuses renamed, empty and oversized files', async () => {
    expect(await checkReelFile(mp4())).toBeNull();
    expect(await checkReelFile(new File(['MZ this is a program'], 'clip.mp4', { type: 'video/mp4' }))).toMatch(/not an MP4/);
    expect(await checkReelFile(new File([], 'clip.mp4', { type: 'video/mp4' }))).toMatch(/Choose/);
    const big = mp4();
    Object.defineProperty(big, 'size', { value: 50 * 1024 * 1024 + 1 });
    expect(await checkReelFile(big)).toMatch(/larger than 50 MB/);
  });
});

describe('readTelemetryFile', () => {
  it('explains what is wrong with the file', async () => {
    await expect(readTelemetryFile(new File(['{'], 't.json'))).rejects.toThrow('not valid JSON');
    const backwards = { weapon: 'x', samples: [[5, 0, 0, 0], [1, 0, 0, 0]] };
    await expect(readTelemetryFile(new File([JSON.stringify(backwards)], 't.json'))).rejects.toThrow('Sample times must increase');
  });
});

describe('publishReel', () => {
  const signed = { uploadUrl: 'https://bucket.example/put?sig=1', key: 'reels/u/1.mp4', headers: { 'Content-Type': 'video/mp4' } };

  it('signs, uploads to storage and saves the key; the API never receives the file', async () => {
    const put = vi.spyOn(uploader, 'uploadWithProgress').mockResolvedValue();
    const fetchMock = stubFetch({
      'POST /api/v2/pulse/reels/sign': () => ({ body: signed }),
      'POST /api/v2/pulse/reels': () => ({ status: 201, body: reel() }),
    });
    const file = mp4();
    await publishReel('tok', file, draft, { signal, onProgress: () => {} });
    expect(put).toHaveBeenCalledWith(signed.uploadUrl, file, signed.headers, expect.any(Function), signal, undefined);
    const bodies = fetchMock.mock.calls.map(([, init]) => init?.body);
    expect(bodies.every((b) => typeof b === 'string')).toBe(true);
    expect(JSON.parse(bodies[1] as string)).toEqual({ ...draft, key: signed.key });
  });

  it('passes the signed form fields on when storage is Cloudinary', async () => {
    const put = vi.spyOn(uploader, 'uploadWithProgress').mockResolvedValue();
    const fields = { api_key: '123', signature: 'abc' };
    stubFetch({
      'POST /api/v2/pulse/reels/sign': () => ({ body: { ...signed, headers: {}, fields } }),
      'POST /api/v2/pulse/reels': () => ({ status: 201, body: reel() }),
    });
    await publishReel('tok', mp4(), draft, { signal, onProgress: () => {} });
    expect(put.mock.lastCall?.[5]).toEqual(fields);
  });

  it('saves nothing when storage refuses the upload', async () => {
    vi.spyOn(uploader, 'uploadWithProgress').mockRejectedValue(new Error('Storage rejected upload (HTTP 403)'));
    const fetchMock = stubFetch({ 'POST /api/v2/pulse/reels/sign': () => ({ body: signed }) });
    await expect(publishReel('tok', mp4(), draft, { signal, onProgress: () => {} })).rejects.toThrow('HTTP 403');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
