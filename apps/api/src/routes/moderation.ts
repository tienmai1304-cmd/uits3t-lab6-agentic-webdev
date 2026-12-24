import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../auth/requireAuth.js';
import { requireRole } from '../auth/requireRole.js';
import type { TokenVerifier } from '../auth/verifier.js';
import { HttpError } from '../http/errors.js';
import { hasRole, type AuditEntry, type Moderation, type Role } from '../moderation/store.js';
import { decodeCursor } from '../posts/cursor.js';
import type { ModeratedPost, PostRepository } from '../posts/repository.js';
import { POST_HIDDEN, POSTS_CHANNEL, publishSafely, type RealtimePublisher } from '../realtime/publisher.js';

const IdParam = z.object({ id: z.string().min(1).max(64) });
const VisibilityBody = z.strictObject({ hidden: z.boolean(), reason: z.string().trim().min(3).max(280) });
const PostsQuery = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.string().min(1).max(256).optional(),
});
const LogQuery = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  targetId: z.string().min(1).max(64).optional(),
});

export interface ModerationRouterDeps {
  verify: TokenVerifier;
  moderation: Moderation | null;
  posts: PostRepository;
  realtime: RealtimePublisher;
  demoRoles: boolean;
  /** While true, the posts change stream publishes and this route does not. */
  streamActive?: (() => boolean) | undefined;
}

/** /api/v2/moderation: posts live in MongoDB, roles and the log in PostgreSQL. */
export function moderationRouter({ verify, moderation, posts, realtime, demoRoles, streamActive = () => false }: ModerationRouterDeps): Router {
  const router = Router();
  router.use(requireAuth(verify));

  /** The caller's own roles; the page uses it to decide what to show. The other routes check again. */
  router.get('/me', async (req, res) => {
    const roles: Role[] = moderation ? await moderation.roles.rolesOf(req.user!.uid) : [];
    res.json({ configured: moderation !== null, roles, canModerate: hasRole(roles, 'moderator'), demoRoles: demoRoles && moderation !== null });
  });

  if (!moderation) {
    router.use(() => {
      throw new HttpError(503, 'Moderation is not configured');
    });
    return router;
  }
  const { roles, audit } = moderation;
  const moderator = requireRole(roles, 'moderator');

  if (demoRoles) {
    router.put('/demo-role', async (req, res) => {
      await roles.grant(req.user!.uid, 'moderator');
      res.status(204).end();
    });
  }

  router.get('/posts', moderator, async (req, res) => {
    const { limit, cursor } = PostsQuery.parse(req.query);
    res.json(await posts.listAll({ limit, cursor: cursor ? decodeCursor(cursor) : undefined }));
  });

  router.get('/log', moderator, async (req, res) => {
    res.json({ items: await audit.list(LogQuery.parse(req.query)) });
  });

  /**
   * Two databases cannot share a transaction, so the order matters: log first, then change the post.
   * A crash in between leaves a log entry without an effect, never a hidden post nobody signed for.
   */
  async function changePost(entry: AuditEntry, hidden: boolean): Promise<ModeratedPost> {
    const logged = await audit.append(entry);
    try {
      const post = await posts.setHidden(entry.targetId, hidden);
      if (!post) throw new HttpError(404, 'Post not found');
      return post;
    } catch (err) {
      await audit
        .append({ ...entry, action: 'post_change_failed', reason: `Entry ${logged.id} was not carried out` })
        .catch((logError: unknown) => console.error(`[api] could not log a failed moderation: ${(logError as Error).message}`));
      throw err;
    }
  }

  // The wanted state instead of "toggle": a repeated request changes nothing and logs nothing.
  router.put('/posts/:id/visibility', moderator, async (req, res) => {
    const { id } = IdParam.parse(req.params);
    const { hidden, reason } = VisibilityBody.parse(req.body);
    const current = await posts.getAny(id);
    if (!current) throw new HttpError(404, 'Post not found');
    if (current.hidden === hidden) {
      res.json(current);
      return;
    }
    const post = await changePost({ actorUid: req.user!.uid, action: hidden ? 'post_hide' : 'post_restore', targetId: current._id, reason }, hidden);
    if (hidden && !streamActive()) await publishSafely(realtime, POSTS_CHANNEL, POST_HIDDEN, { _id: post._id });
    res.json(post);
  });

  return router;
}
