import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, normalize } from 'node:path';
import { tmpdir } from 'node:os';
import express, { Router } from 'express';
import { ALLOWED_MIME, MAX_UPLOAD_BYTES, SIGNED_URL_TTL_SECONDS, type AllowedMime } from './policy.js';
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
    async presignPut(key, mimeType: AllowedMime, size) {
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

  router.put(
    '/dev-bucket/*key',
    express.raw({ type: [...ALLOWED_MIME], limit: MAX_UPLOAD_BYTES }),
    async (req, res) => {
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
      const body = req.body as Buffer;
      if (!Buffer.isBuffer(body) || body.length !== size) {
        res.status(400).json({ error: 'ContentLengthMismatch' });
        return;
      }
      const path = safePath(key);
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, body);
      await writeFile(`${path}.type`, mime);
      res.status(200).end();
    },
  );

  router.get('/dev-bucket/*key', async (req, res) => {
    const path = safePath((req.params as { key: string[] }).key.join('/'));
    try {
      const [body, type] = await Promise.all([readFile(path), readFile(`${path}.type`, 'utf8')]);
      res.type(type).set('Cache-Control', 'public, max-age=31536000, immutable').send(body);
    } catch {
      res.status(404).end();
    }
  });

  return { driver, router };
}
