import type { RequestHandler } from 'express';
import { HttpError } from '../http/errors.js';
import type { TokenVerifier, VerifiedUser } from './verifier.js';

declare module 'express-serve-static-core' {
  interface Request {
    user?: VerifiedUser;
  }
}

/** Bearer ID token guard: any missing or invalid token → HTTP 401. */
export function requireAuth(verify: TokenVerifier): RequestHandler {
  return async (req, _res, next) => {
    const header = req.headers.authorization ?? '';
    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) throw new HttpError(401, 'Missing bearer token');
    try {
      req.user = await verify(token);
    } catch {
      throw new HttpError(401, 'Invalid or expired token');
    }
    next();
  };
}
