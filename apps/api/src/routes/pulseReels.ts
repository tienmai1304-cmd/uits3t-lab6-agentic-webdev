import { Router, type RequestHandler } from 'express';
import { requireAuth } from '../auth/requireAuth.js';
import type { TokenVerifier } from '../auth/verifier.js';
import { HttpError } from '../http/errors.js';
import { buildReelKey, REEL_MIME, reelPrefix, ReelSignRequestSchema } from '../media/policy.js';
import type { StorageDriver } from '../media/storage.js';
import { CreateReelSchema, ListReelsQuery, type ReelRepository } from '../pulse/reels.js';

/**
 * /api/v2/pulse/reels. The video goes from the browser straight to object storage:
 * /sign hands out a 120 s PUT URL, and POST / stores metadata about the uploaded key.
 */
export function reelsRouter(verify: TokenVerifier, storage: StorageDriver, reels: ReelRepository, limit: RequestHandler): Router {
  const router = Router();
  const auth = requireAuth(verify);

  router.get('/', async (req, res) => {
    res.json(await reels.list(ListReelsQuery.parse(req.query)));
  });

  router.post('/sign', auth, limit, async (req, res) => {
    const { mimeType, size } = ReelSignRequestSchema.parse(req.body);
    res.json(await storage.presignPut(buildReelKey(req.user!.uid), mimeType, size));
  });

  router.post('/', auth, async (req, res) => {
    const { key, dossierId, telemetry, title, captionsVtt } = CreateReelSchema.parse(req.body);
    const prefix = reelPrefix(req.user!.uid);
    if (!key.startsWith(prefix) || !/^[\w-]+\.mp4$/.test(key.slice(prefix.length))) {
      throw new HttpError(403, 'This upload does not belong to you');
    }
    const reel = await reels.create({
      title,
      captionsVtt,
      dossierId: dossierId ?? null,
      telemetry: telemetry ?? null,
      authorUid: req.user!.uid,
      sources: [{ src: storage.publicUrl(key), type: REEL_MIME }],
    });
    res.status(201).json(reel);
  });

  return router;
}
