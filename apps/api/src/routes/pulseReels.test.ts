import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { MAX_REEL_BYTES } from '../media/policy.js';
import { SEED_DOSSIERS, SEED_REELS } from '../pulse/seed.js';
import { demoTelemetry, TelemetrySchema } from '../pulse/telemetry.js';
import { AUTH, OTHER_AUTH, testApp } from '../test/testApp.js';

const BASE = '/api/v2/pulse/reels';
const MP4 = Buffer.from([0, 0, 0, 0x18, ...Buffer.from('ftypisom'), 0, 0, 2, 0]);
const captionsVtt = 'WEBVTT\n\n00:00.000 --> 00:01.000\n[No speech]\n';

describe('reels', () => {
  it('sign → PUT to storage → save → list, with the video never in a JSON route', async () => {
    const app = testApp();
    const signed = await request(app).post(`${BASE}/sign`).set('Authorization', AUTH).send({ mimeType: 'video/mp4', size: MP4.length }).expect(200);
    expect(signed.body).toMatchObject({ expiresIn: 120, headers: { 'Content-Type': 'video/mp4' } });
    const put = new URL(signed.body.uploadUrl);
    await request(app).put(put.pathname + put.search).set('Content-Type', 'video/mp4').send(MP4).expect(200);

    const body = { key: signed.body.key, title: 'My handcam', captionsVtt, dossierId: SEED_DOSSIERS[0]!._id, telemetry: demoTelemetry() };
    const saved = await request(app).post(BASE).set('Authorization', AUTH).send(body).expect(201);
    expect(saved.body.sources).toEqual([{ src: signed.body.publicUrl, type: 'video/mp4' }]);
    const list = await request(app).get(`${BASE}?dossierId=${SEED_DOSSIERS[0]!._id}`).expect(200);
    expect(list.body.items.map((r: { _id: string }) => r._id)).toEqual([saved.body._id, SEED_REELS[0]!._id]);
  });

  it('refuses other containers and files over 50 MB before anything is uploaded', async () => {
    const sign = (body: object) => request(testApp()).post(`${BASE}/sign`).set('Authorization', AUTH).send(body);
    await sign({ mimeType: 'video/webm', size: 10 }).expect(400);
    await sign({ mimeType: 'video/mp4', size: MAX_REEL_BYTES + 1 }).expect(400);
    await sign({ mimeType: 'video/mp4', size: MAX_REEL_BYTES }).expect(200);
  });

  it("403 for somebody else's key, path tricks and foreign URLs", async () => {
    const app = testApp();
    const signed = await request(app).post(`${BASE}/sign`).set('Authorization', OTHER_AUTH).send({ mimeType: 'video/mp4', size: 5 });
    const own = 'reels/demo-123e4567-e89b-12d3-a456-426614174000';
    for (const key of [signed.body.key, `${own}/../x/1.mp4`, 'https://evil.example/x.mp4', `${own}/a/b.mp4`]) {
      const res = await request(app).post(BASE).set('Authorization', AUTH).send({ key, title: 'Reel', captionsVtt });
      expect(res.status, key).toBe(403);
    }
  });

  it('400 without usable captions', async () => {
    for (const bad of ['', 'hello', 'WEBVTT\n']) {
      const res = await request(testApp()).post(BASE).set('Authorization', AUTH).send({ key: 'k', title: 'Reel', captionsVtt: bad });
      expect(res.status, JSON.stringify(bad)).toBe(400);
    }
  });
});

describe('telemetry contract', () => {
  it('accepts the demo recording and refuses time that runs backwards', () => {
    const demo = demoTelemetry();
    expect(TelemetrySchema.safeParse(demo).success).toBe(true);
    expect(demo.samples.filter((s) => s[3] === 1)).toHaveLength(20);
    expect(TelemetrySchema.safeParse({ ...demo, samples: [...demo.samples].reverse() }).success).toBe(false);
  });
});
