import { Router, type RequestHandler } from 'express';
import { requireAuth } from '../auth/requireAuth.js';
import type { TokenVerifier } from '../auth/verifier.js';
import { HttpError } from '../http/errors.js';
import { CLOUDINARY_TTL_SECONDS, signCloudinaryParams, type CloudinaryConfig } from '../media/cloudinaryDriver.js';
import { buildObjectKey, SignRequestSchema } from '../media/policy.js';
import type { StorageDriver } from '../media/storage.js';

/** Folder of the Homework 4 contract. */
const EVIDENCE_FOLDER = 'evidence-feed';

/**
 * POST /api/v2/media/sign — returns a short-lived direct upload for the configured storage.
 * POST /api/v2/media/sign-cloudinary — the Homework 4 contract: signature, timestamp, folder, ttl.
 */
export function mediaRouter(verify: TokenVerifier, storage: StorageDriver, cloudinary: CloudinaryConfig | null, limit: RequestHandler): Router {
  const router = Router();
  router.post('/sign', requireAuth(verify), limit, async (req, res) => {
    // ZodError (bad MIME / > 5MB) is forwarded to errorHandler → 400.
    const { mimeType, size } = SignRequestSchema.parse(req.body);
    const key = buildObjectKey(req.user!.uid, mimeType);
    const signed = await storage.presignPut(key, mimeType, size);
    res.json({ ...signed, driver: storage.name });
  });
  router.post('/sign-cloudinary', requireAuth(verify), limit, (_req, res) => {
    if (!cloudinary) throw new HttpError(503, 'Cloudinary is not configured');
    const timestamp = Math.floor(Date.now() / 1000);
    // `folder` only: Cloudinary then picks a random id, so nobody can choose or replace one.
    const signature = signCloudinaryParams({ folder: EVIDENCE_FOLDER, timestamp }, cloudinary.apiSecret);
    res.json({
      signature,
      timestamp,
      folder: EVIDENCE_FOLDER,
      apiKey: cloudinary.apiKey,
      cloudName: cloudinary.cloudName,
      ttl: CLOUDINARY_TTL_SECONDS,
    });
  });
  return router;
}
