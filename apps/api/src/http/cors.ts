import type { RequestHandler } from 'express';

/**
 * Strict CORS allowlist: unknown origins get no CORS headers at all, and the browser then
 * refuses to hand the answer to the page. Origins are compared as whole strings.
 */
export function cors(origins: readonly string[]): RequestHandler {
  return (req, res, next) => {
    // The answer depends on Origin even when no CORS header is sent, so a cache must always know.
    res.vary('Origin');
    const origin = req.headers.origin;
    if (origin && origins.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
      res.setHeader('Access-Control-Expose-Headers', 'Retry-After');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  };
}
