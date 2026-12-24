import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createCloudinaryDriver } from '../media/cloudinaryDriver.js';
import { createLocalBucket } from '../media/localBucket.js';
import { createS3Driver } from '../media/s3Driver.js';
import type { StorageDriver } from '../media/storage.js';
import { createMemoryRepository } from '../posts/repository.js';
import { AUTH, OTHER_AUTH, OTHER_UID, TEST_UID, testApp } from '../test/testApp.js';

const keys = { accessKeyId: 'test-key', secretAccessKey: 'test-secret' };
const DRIVERS: [string, () => StorageDriver][] = [
  ['r2', () => createS3Driver({ bucket: 'b', cdnBaseUrl: 'https://media.example.com/', endpoint: 'https://acc.r2.cloudflarestorage.com', ...keys })],
  ['r2 below a path', () => createS3Driver({ bucket: 'b', cdnBaseUrl: 'https://media.example.com/files', endpoint: 'https://acc.r2.cloudflarestorage.com', ...keys })],
  ['cloudinary', () => createCloudinaryDriver({ cloudName: 'demo-cloud', apiKey: '123', apiSecret: 'test-secret' })],
  ['local dev bucket', () => createLocalBucket({ publicBaseUrl: 'http://127.0.0.1:4000' }).driver],
];

describe.each(DRIVERS)('POST /api/v2/posts mediaUrl with %s', (_name, driver) => {
  const setup = () => {
    const app = testApp({ storage: driver() });
    const sign = async (mimeType: string) =>
      (await request(app).post('/api/v2/media/sign').set('Authorization', AUTH).send({ mimeType, size: 10 }).expect(200)).body.publicUrl as string;
    const post = (mediaUrl: string, auth = AUTH) =>
      request(app).post('/api/v2/posts').set('Authorization', auth).send({ username: 'fan', caption: 'round 12', mediaUrl });
    return { app, sign, post };
  };

  it.each(['image/jpeg', 'image/png', 'image/webp'])('accepts the address it signed for %s', async (mime) => {
    const { sign, post } = setup();
    const url = await sign(mime);
    const res = await post(url);
    expect(res.status).toBe(201);
    expect(res.body.mediaUrl).toBe(url);
  });

  it('stores only the clean address when white space or a line break was sent with it', async () => {
    const { sign, post } = setup();
    const url = await sign('image/png');
    for (const sent of [` ${url}\n`, url.replace('evidence/', 'evidence/\n')]) {
      expect((await post(sent)).body.mediaUrl).toBe(url);
    }
  });

  it('refuses the address of an upload that another user signed', async () => {
    const { sign, post } = setup();
    expect((await post(await sign('image/png'), OTHER_AUTH)).status).toBe(400);
  });

  it.each<[string, (url: string) => string]>([
    ['another host', (u) => u.replace(new URL(u).host, 'evil.example')],
    ['the host as user name of another one', (u) => u.replace(new URL(u).host, `${new URL(u).host}@evil.example`)],
    ['another scheme', (u) => u.replace(/^https?/, 'ftp')],
    ["another user's folder", (u) => u.replace(TEST_UID, OTHER_UID)],
    ['".." out of the folder', (u) => u.replace(`${TEST_UID}/`, `${TEST_UID}/../${OTHER_UID}/`)],
    ['".." that ends in the own folder', (u) => u.replace(`${TEST_UID}/`, `x/../${TEST_UID}/`)],
    ['an encoded ".."', (u) => u.replace(`${TEST_UID}/`, `${TEST_UID}/%2e%2e/${OTHER_UID}/`)],
    ['an encoded slash', (u) => u.replace(`${TEST_UID}/`, `${TEST_UID}%2F`)],
    ['a query string', (u) => `${u}?x=1`],
    ['an empty query string', (u) => `${u}?`],
    ['a fragment', (u) => `${u}#x`],
    ['a reel key', (u) => u.replace('evidence/', 'reels/')],
    ['another file type', (u) => u.replace(/\.png$/, '.svg')],
    ['a made-up name', (u) => u.replace(/[^/]+$/, 'x.png')],
    ['the folder itself', (u) => u.replace(/[^/]+$/, '')],
  ])('refuses %s', async (_case, tamper) => {
    const { app, sign, post } = setup();
    const signed = await sign('image/png');
    const bad = tamper(signed);
    expect(bad).not.toBe(signed);
    const res = await post(bad);
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('mediaUrl must be the address of an image you uploaded here');
    expect((await request(app).get('/api/v2/posts').expect(200)).body.items).toEqual([]);
  });
});

it('posts saved before this rule still load, one by one and in the feed', async () => {
  const posts = createMemoryRepository();
  const old = await posts.create('a', { username: 'fan', caption: 'old', mediaUrl: 'https://old-cdn.example.com/a.png?v=1' });
  const app = testApp({ posts });
  expect((await request(app).get(`/api/v2/posts/${old._id}`).expect(200)).body).toEqual(old);
  expect((await request(app).get('/api/v2/posts').expect(200)).body.items).toEqual([old]);
  await request(app).patch(`/api/v2/posts/${old._id}/like`).set('Authorization', AUTH).send({ liked: true }).expect(200);
});
