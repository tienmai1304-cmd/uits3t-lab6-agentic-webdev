import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createLocalBucket } from './localBucket.js';

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

function setup(nowMs = 1_000_000) {
  let clock = nowMs;
  const bucket = createLocalBucket({
    publicBaseUrl: 'http://127.0.0.1:4000',
    dir: mkdtempSync(join(tmpdir(), 'bucket-test-')),
    now: () => clock,
  });
  const app = express().use(bucket.router);
  return { bucket, app, advance: (ms: number) => (clock += ms) };
}

const pathOf = (u: string) => new URL(u).pathname + new URL(u).search;

describe('local dev bucket', () => {
  it('accepts a valid signed PUT and serves the object back', async () => {
    const { bucket, app } = setup();
    const signed = await bucket.driver.presignPut('evidence/u1/a.png', 'image/png', PNG.length);
    await request(app).put(pathOf(signed.uploadUrl)).set('Content-Type', 'image/png').send(PNG).expect(200);
    const got = await request(app).get(new URL(signed.publicUrl).pathname).expect(200);
    expect(got.headers['content-type']).toBe('image/png');
  });

  it('rejects a PUT whose content-type differs from the signed one', async () => {
    const { bucket, app } = setup();
    const signed = await bucket.driver.presignPut('evidence/u1/b.png', 'image/png', PNG.length);
    await request(app).put(pathOf(signed.uploadUrl)).set('Content-Type', 'image/jpeg').send(PNG).expect(403);
  });

  it('rejects an expired signature', async () => {
    const { bucket, app, advance } = setup();
    const signed = await bucket.driver.presignPut('evidence/u1/c.png', 'image/png', PNG.length);
    advance(121_000);
    const res = await request(app).put(pathOf(signed.uploadUrl)).set('Content-Type', 'image/png').send(PNG);
    expect(res.status).toBe(403);
    expect(res.body.error).toBe('RequestExpired');
  });

  it('refuses a body larger or smaller than the signed size and keeps nothing', async () => {
    const { bucket, app } = setup();
    for (const body of [Buffer.concat([PNG, PNG]), PNG.subarray(0, 4)]) {
      const signed = await bucket.driver.presignPut('evidence/u1/d.png', 'image/png', PNG.length);
      const res = await request(app).put(pathOf(signed.uploadUrl)).set('Content-Type', 'image/png').send(body);
      expect(res.status).toBe(400);
      await request(app).get('/dev-bucket/evidence/u1/d.png').expect(404);
    }
  });

  it('serves byte ranges so a <video> can seek', async () => {
    const { bucket, app } = setup();
    const signed = await bucket.driver.presignPut('reels/u1/a.mp4', 'video/mp4', PNG.length);
    await request(app).put(pathOf(signed.uploadUrl)).set('Content-Type', 'video/mp4').send(PNG).expect(200);
    const part = await request(app).get('/dev-bucket/reels/u1/a.mp4').set('Range', 'bytes=2-4').expect(206);
    expect(part.headers['content-range']).toBe(`bytes 2-4/${PNG.length}`);
    expect(part.headers['content-type']).toBe('video/mp4');
  });
});
