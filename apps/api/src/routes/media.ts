import { Router } from 'express';
import { requireAuth } from '../auth/requireAuth.js';
import type { TokenVerifier } from '../auth/verifier.js';
import { buildObjectKey, SignRequestSchema } from '../media/policy.js';
import type { StorageDriver } from '../media/storage.js';

/** POST /api/v2/media/sign — returns a short-lived direct-upload URL. */
export function mediaRouter(verify: TokenVerifier, storage: StorageDriver): Router {
  const router = Router();
  router.post('/sign', requireAuth(verify), async (req, res) => {
    // ZodError (bad MIME / > 5MB) is forwarded to errorHandler → 400.
    const { mimeType, size } = SignRequestSchema.parse(req.body);
    const key = buildObjectKey(req.user!.uid, mimeType);
    const signed = await storage.presignPut(key, mimeType, size);
    res.json({ ...signed, driver: storage.name });
  });
  return router;
}
