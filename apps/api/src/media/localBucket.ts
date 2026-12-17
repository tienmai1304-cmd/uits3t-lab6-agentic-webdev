import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join, normalize } from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { tmpdir } from 'node:os';
import { Router } from 'express';
import { SIGNED_URL_TTL_SECONDS, type UploadMime } from './policy.js';
import type { StorageDriver } from './storage.js';

/**
 * DEV-ONLY object-store emulator so the presigned flow runs without R2/S3 keys.
 * It behaves like a bucket: it only accepts PUTs carrying a valid, unexpired
 * HMAC signature bound to key + content-type + size. Production uses s3Driver.
 */
export interface LocalBucketOptions {
  publicBaseUrl: string;
  dir?: string;
  secret?: Buffer;
  now?: () => number;
}

export function createLocalBucket(opts: LocalBucketOptions) {
  const secret = opts.secret ?? randomBytes(32);
  const dir = opts.dir ?? join(tmpdir(), 'lab6-dev-bucket');
  const now = opts.now ?? Date.now;
  const base = opts.publicBaseUrl.replace(/\/$/, '');

  const sign = (key: string, mime: string, size: number, exp: number) =>
    createHmac('sha256', secret).update(`${key}\n${mime}\n${size}\n${exp}`).digest('hex');

  const driver: StorageDriver = {
    name: 'local-dev-bucket',
    publicUrl: (key) => `${base}/dev-bucket/${key}`,
    async presignPut(key, mimeType: UploadMime, size) {
      const exp = Math.floor(now() / 1000) + SIGNED_URL_TTL_SECONDS;
      const sig = sign(key, mimeType, size, exp);
      const q = new URLSearchParams({ exp: String(exp), size: String(size), sig });
      return {
        uploadUrl: `${base}/dev-bucket/${key}?${q}`,
        publicUrl: `${base}/dev-bucket/${key}`,
        key,
        expiresIn: SIGNED_URL_TTL_SECONDS,
        headers: { 'Content-Type': mimeType },
      };
    },
  };

  const router = Router();
  const safePath = (key: string) => {
    const p = normalize(join(dir, key));
    if (!p.startsWith(dir)) throw Object.assign(new Error('Bad key'), { status: 400 });
    return p;
  };

  // Streams the body to disk: a 50 MB reel must not sit in the API process's memory, even in development.
  router.put('/dev-bucket/*key', async (req, res) => {
    const key = (req.params as { key: string[] }).key.join('/');
    const exp = Number(req.query.exp);
    const size = Number(req.query.size);
    const given = Buffer.from(String(req.query.sig ?? ''), 'hex');
    const mime = String(req.headers['content-type'] ?? '');
    const expected = Buffer.from(sign(key, mime, size, exp), 'hex');
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
      res.status(403).json({ error: 'SignatureDoesNotMatch' });
      return;
    }
    if (Math.floor(now() / 1000) > exp) {
      res.status(403).json({ error: 'RequestExpired' });
      return;
    }
    const path = safePath(key);
    const partial = `${path}.${randomBytes(4).toString('hex')}.partial`;
    await mkdir(dirname(path), { recursive: true });
    let received = 0;
    const meter = new Transform({
      transform(chunk: Buffer, _encoding, done) {
        received += chunk.length;
        done(received > size ? new Error('ContentLengthMismatch') : null, chunk);
      },
    });
    try {
      await pipeline(req, meter, createWriteStream(partial));
      if (received !== size) throw new Error('ContentLengthMismatch');
      await rename(partial, path);
    } catch {
      await rm(partial, { force: true });
      // The rest of an oversized body is not read, so the connection cannot be reused.
      if (!res.destroyed) res.status(400).set('Connection', 'close').json({ error: 'ContentLengthMismatch' });
      return;
    }
    await writeFile(`${path}.type`, mime);
    res.status(200).end();
  });

  // sendFile streams and answers Range requests, which <video> needs for seeking.
  router.get('/dev-bucket/*key', async (req, res) => {
    const path = safePath((req.params as { key: string[] }).key.join('/'));
    const type = await readFile(`${path}.type`, 'utf8').catch(() => null);
    if (type === null) {
      res.status(404).end();
      return;
    }
    // Loaded by <video> and <img> on the web app's origin, like a public CDN.
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.type(type);
    res.sendFile(path, { immutable: true, maxAge: '365d', dotfiles: 'allow' });
  });

  return { driver, router };
}
