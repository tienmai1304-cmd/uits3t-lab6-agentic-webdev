import express, { type Express, type Router } from 'express';
import type { TokenVerifier } from './auth/verifier.js';
import { cors } from './http/cors.js';
import { errorHandler } from './http/errors.js';
import { createMemoryCounters, rateLimit, type CounterStore } from './http/rateLimit.js';
import { securityHeaders } from './http/securityHeaders.js';
import type { CloudinaryConfig } from './media/cloudinaryDriver.js';
import type { StorageDriver } from './media/storage.js';
import type { Moderation } from './moderation/store.js';
import type { PostRepository } from './posts/repository.js';
import { createMemoryDossiers, type DossierRepository } from './pulse/repository.js';
import { createMemoryReels, type ReelRepository } from './pulse/reels.js';
import { noopPublisher, type RealtimePublisher } from './realtime/publisher.js';
import { avatarRouter } from './routes/avatar.js';
import { mediaRouter } from './routes/media.js';
import { moderationRouter } from './routes/moderation.js';
import { postsRouter } from './routes/posts.js';
import { dossiersRouter } from './routes/pulseDossiers.js';
import { reelsRouter } from './routes/pulseReels.js';

/** Signed uploads per person: far above normal use, low enough to stop a script. */
const SIGN_LIMIT = { limit: 20, windowSeconds: 60 };

export interface AppDeps {
  verify: TokenVerifier;
  storage: StorageDriver;
  /** Enables POST /api/v2/media/sign-cloudinary; without it that route answers 503. */
  cloudinary?: CloudinaryConfig | null | undefined;
  posts: PostRepository;
  corsOrigins: readonly string[];
  /** Roles and moderation log; without it the moderation routes answer 503. */
  moderation?: Moderation | null | undefined;
  /** Lets anybody signed in become a moderator. Only for the demo, where all data is in memory. */
  demoRoles?: boolean | undefined;
  /** Counters of the upload limit: Redis, or this process when omitted. */
  counters?: CounterStore | undefined;
  signLimit?: { limit: number; windowSeconds: number } | undefined;
  /** S3T Pulse dossiers; an empty in-memory store when omitted. */
  dossiers?: DossierRepository | undefined;
  reels?: ReelRepository | undefined;
  /** Uids that may edit any dossier and award the "verified" status. */
  moderatorUids?: readonly string[] | undefined;
  /** Pusher in production, no-op in demo mode and tests. */
  realtime?: RealtimePublisher | undefined;
  /** See DossierRouterDeps.changeStreamActive. */
  changeStreamActive?: (() => boolean) | undefined;
  /** While true, the posts change stream publishes new and hidden posts, and the routes do not. */
  postsStreamActive?: (() => boolean) | undefined;
  /** Dev bucket emulator routes, mounted only when no R2/S3 is configured. */
  devRouter?: Router | undefined;
}

/** Builds the Express 5 app without listening, so tests can mount it with supertest. */
export function createApp(deps: AppDeps): Express {
  const realtime = deps.realtime ?? noopPublisher;
  const counters = deps.counters ?? createMemoryCounters();
  // One limiter for every route that signs, so they share one budget.
  const signLimit = rateLimit(counters, { name: 'sign', ...(deps.signLimit ?? SIGN_LIMIT) });
  const app = express();
  app.disable('x-powered-by');
  app.use(securityHeaders, cors(deps.corsOrigins));
  if (deps.devRouter) app.use(deps.devRouter);
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, storage: deps.storage.name, db: deps.posts.kind, realtime: realtime.name, ...(deps.moderation?.kind === 'postgres' ? { sql: 'postgres' } : {}), ...(counters.kind === 'redis' ? { rateLimit: 'redis' } : {}) });
  });
  app.use('/api/v2/media', mediaRouter(deps.verify, deps.storage, deps.cloudinary ?? null, signLimit));
  app.use('/api/v2/posts', postsRouter(deps.verify, deps.storage, deps.posts, realtime, deps.postsStreamActive));
  app.use(
    '/api/v2/moderation',
    moderationRouter({ verify: deps.verify, moderation: deps.moderation ?? null, posts: deps.posts, realtime, demoRoles: deps.demoRoles ?? false, streamActive: deps.postsStreamActive }),
  );
  app.use('/api/v2/avatar', avatarRouter(deps.verify));
  app.use(
    '/api/v2/pulse/dossiers',
    dossiersRouter({
      verify: deps.verify,
      dossiers: deps.dossiers ?? createMemoryDossiers(),
      moderators: new Set(deps.moderatorUids ?? []),
      realtime,
      ...(deps.changeStreamActive ? { changeStreamActive: deps.changeStreamActive } : {}),
    }),
  );
  app.use('/api/v2/pulse/reels', reelsRouter(deps.verify, deps.storage, deps.reels ?? createMemoryReels(), signLimit));

  app.use((_req, res) => {
    res.status(404).json({ error: 'Not found' });
  });
  app.use(errorHandler);
  return app;
}
