import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/**
 * Express 5 forwards rejected promises from async handlers here automatically,
 * so routes need no try/catch boilerplate.
 */
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof ZodError) {
    res.status(400).json({
      error: 'Validation failed',
      issues: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    });
    return;
  }
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  // Multer limit errors (e.g. LIMIT_FILE_SIZE) are client errors.
  if ((err as { name?: string }).name === 'MulterError') {
    res.status(400).json({ error: (err as Error).message });
    return;
  }
  const status = typeof (err as { status?: unknown }).status === 'number' ? (err as { status: number }).status : 500;
  if (status >= 500) console.error('[api] unhandled error', err);
  res.status(status).json({ error: status >= 500 ? 'Internal Server Error' : String((err as Error).message) });
};
