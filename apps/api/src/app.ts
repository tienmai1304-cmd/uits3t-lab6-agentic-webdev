import express, { type Express, type RequestHandler, type Router } from 'express';
import type { TokenVerifier } from './auth/verifier.js';
import { errorHandler } from './http/errors.js';
import type { StorageDriver } from './media/storage.js';
import type { PostRepository } from './posts/repository.js';
import { avatarRouter } from './routes/avatar.js';
import { mediaRouter } from './routes/media.js';
import { postsRouter } from './routes/posts.js';

export interface AppDeps {
  verify: TokenVerifier;
  storage: StorageDriver;
  posts: PostRepository;
  corsOrigins: readonly string[];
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
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, OPTIONS');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  };
}

const securityHeaders: RequestHandler = (_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Frame-Options', 'DENY');
  next();
};

/** Builds the Express 5 app without listening, so tests can mount it with supertest. */
export function createApp(deps: AppDeps): Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(securityHeaders, cors(deps.corsOrigins));
  if (deps.devRouter) app.use(deps.devRouter);
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, storage: deps.storage.name, db: deps.posts.kind });
  });
  app.use('/api/v2/media', mediaRouter(deps.verify, deps.storage));
  app.use('/api/v2/posts', postsRouter(deps.verify, deps.posts));
  app.use('/api/v2/avatar', avatarRouter(deps.verify));

  app.use((_req, res) => {
    res.status(404).json({ error: 'Not found' });
  });
  app.use(errorHandler);
  return app;
}
