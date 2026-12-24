import express, { type Express, type RequestHandler, type Router } from 'express';
import type { TokenVerifier } from './auth/verifier.js';
import { errorHandler } from './http/errors.js';
import { securityHeaders } from './http/securityHeaders.js';
import type { CloudinaryConfig } from './media/cloudinaryDriver.js';
import type { StorageDriver } from './media/storage.js';
import type { PostRepository } from './posts/repository.js';
import { createMemoryDossiers, type DossierRepository } from './pulse/repository.js';
import { createMemoryReels, type ReelRepository } from './pulse/reels.js';
import { noopPublisher, type RealtimePublisher } from './realtime/publisher.js';
import { avatarRouter } from './routes/avatar.js';
import { mediaRouter } from './routes/media.js';
import { postsRouter } from './routes/posts.js';
import { dossiersRouter } from './routes/pulseDossiers.js';
import { reelsRouter } from './routes/pulseReels.js';

export interface AppDeps {
  verify: TokenVerifier;
  storage: StorageDriver;
  /** Enables POST /api/v2/media/sign-cloudinary; without it that route answers 503. */
  cloudinary?: CloudinaryConfig | null | undefined;
  posts: PostRepository;
  corsOrigins: readonly string[];
  /** S3T Pulse dossiers; an empty in-memory store when omitted. */
  dossiers?: DossierRepository | undefined;
  reels?: ReelRepository | undefined;
  /** Uids that may edit any dossier and award the "verified" status. */
  moderatorUids?: readonly string[] | undefined;
  /** Pusher in production, no-op in demo mode and tests. */
  realtime?: RealtimePublisher | undefined;
  /** See DossierRouterDeps.changeStreamActive. */
  changeStreamActive?: (() => boolean) | undefined;
  /** Dev bucket emulator routes, mounted only when no R2/S3 is configured. */
  devRouter?: Router | undefined;
}

/** Strict CORS allowlist: unknown origins get no CORS headers at all. */
function cors(origins: readonly string[]): RequestHandler {
  return (req, res, next) => {
    const origin = req.headers.origin;
    if (origin && origins.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  };
}

/** Builds the Express 5 app without listening, so tests can mount it with supertest. */
export function createApp(deps: AppDeps): Express {
  const realtime = deps.realtime ?? noopPublisher;
  const app = express();
  app.disable('x-powered-by');
  app.use(securityHeaders, cors(deps.corsOrigins));
  if (deps.devRouter) app.use(deps.devRouter);
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, storage: deps.storage.name, db: deps.posts.kind, realtime: realtime.name });
  });
  app.use('/api/v2/media', mediaRouter(deps.verify, deps.storage, deps.cloudinary));
  app.use('/api/v2/posts', postsRouter(deps.verify, deps.storage, deps.posts, realtime));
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
  app.use('/api/v2/pulse/reels', reelsRouter(deps.verify, deps.storage, deps.reels ?? createMemoryReels()));

  app.use((_req, res) => {
    res.status(404).json({ error: 'Not found' });
  });
  app.use(errorHandler);
  return app;
}
