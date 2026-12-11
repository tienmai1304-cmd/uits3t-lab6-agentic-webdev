import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../auth/requireAuth.js';
import type { TokenVerifier } from '../auth/verifier.js';
import { CreatePostSchema, type PostRepository } from '../posts/repository.js';

const ListQuery = z.object({ limit: z.coerce.number().int().min(1).max(50).default(20) });

export function postsRouter(verify: TokenVerifier, repo: PostRepository): Router {
  const router = Router();

  router.get('/', async (req, res) => {
    const { limit } = ListQuery.parse(req.query);
    res.json(await repo.latest(limit));
  });

  // Only JSON metadata arrives here: the binary already lives in object storage.
  router.post('/', requireAuth(verify), async (req, res) => {
    const input = CreatePostSchema.parse(req.body);
    const post = await repo.create(req.user!.uid, input);
    res.status(201).json(post);
  });

  return router;
}
