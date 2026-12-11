import express, { type Express } from 'express';

/** Builds the Express 5 app without listening, so tests can mount it with supertest. */
export function createApp(): Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });
  return app;
}
