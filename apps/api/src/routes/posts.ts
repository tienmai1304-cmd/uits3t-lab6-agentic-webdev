import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../auth/requireAuth.js';
import type { TokenVerifier } from '../auth/verifier.js';
import { HttpError } from '../http/errors.js';
import { isOwnEvidenceUrl } from '../media/policy.js';
import type { StorageDriver } from '../media/storage.js';
import { decodeCursor } from '../posts/cursor.js';
import { CreatePostSchema, type PostRepository } from '../posts/repository.js';
import { POST_CREATED, POSTS_CHANNEL, publishSafely, type RealtimePublisher } from '../realtime/publisher.js';

const ListQuery = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.string().min(1).max(256).optional(),
});

const IdParam = z.object({ id: z.string().min(1).max(64) });
const VerifyBody = z.object({ verified: z.boolean() }).strict();
const LikeBody = z.object({ liked: z.boolean() }).strict();

export function postsRouter(verify: TokenVerifier, storage: Pick<StorageDriver, 'publicUrl'>, repo: PostRepository, realtime: RealtimePublisher, streamActive: () => boolean = () => false): Router {
  const router = Router();

  // Keyset pagination: newest first, 20 per page, ?cursor= from the previous page's nextCursor.
  router.get('/', async (req, res) => {
    const { limit, cursor } = ListQuery.parse(req.query);
    res.json(await repo.list({ limit, cursor: cursor ? decodeCursor(cursor) : undefined }));
  });

  router.get('/:id', async (req, res) => {
    const { id } = IdParam.parse(req.params);
    const post = await repo.get(id);
    if (!post) throw new HttpError(404, 'Post not found');
    res.json(post);
  });

  // Only JSON metadata arrives here: the binary already lives in object storage.
  router.post('/', requireAuth(verify), async (req, res) => {
    const { clientRequestId, ...input } = CreatePostSchema.parse(req.body);
    // Checked for new posts only: older ones may hold addresses of a previous storage setup.
    if (!isOwnEvidenceUrl(input.mediaUrl, req.user!.uid, storage.publicUrl)) {
      throw new HttpError(400, 'mediaUrl must be the address of an image you uploaded here');
    }
    const uid = req.user!.uid;
    const outcome = clientRequestId
      ? await repo.createOnce(uid, input, clientRequestId)
      : { kind: 'created' as const, post: await repo.create(uid, input) };
    if (outcome.kind === 'conflict') throw new HttpError(409, 'This clientRequestId was already used');
    if (outcome.kind === 'repeated') {
      // Subscribers heard about this post when it was stored.
      res.status(200).json(outcome.post);
      return;
    }
    const { post } = outcome;
    // Delta sync: subscribers prepend this one document instead of refetching /posts.
    // The change stream sends it instead when it runs (posts/changeStream.ts).
    if (!streamActive()) await publishSafely(realtime, POSTS_CHANNEL, POST_CREATED, post);
    res.status(201).json(post);
  });

  // Absolute values instead of "toggle" make retries and double clicks idempotent.
  router.patch('/:id/verify', requireAuth(verify), async (req, res) => {
    const { id } = IdParam.parse(req.params);
    const { verified } = VerifyBody.parse(req.body);
    const post = await repo.setReaction(id, 'verify', req.user!.uid, verified);
    if (!post) throw new HttpError(404, 'Post not found');
    res.json(post);
  });

  router.patch('/:id/like', requireAuth(verify), async (req, res) => {
    const { id } = IdParam.parse(req.params);
    const { liked } = LikeBody.parse(req.body);
    const post = await repo.setReaction(id, 'like', req.user!.uid, liked);
    if (!post) throw new HttpError(404, 'Post not found');
    res.json(post);
  });

  return router;
}
