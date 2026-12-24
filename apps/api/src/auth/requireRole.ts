import type { RequestHandler } from 'express';
import { HttpError } from '../http/errors.js';
import { hasRole, type Role, type RoleStore } from '../moderation/store.js';

/**
 * Use after requireAuth. The role is read on every request, so a revoked role stops working
 * at once; when the database does not answer, the error ends the request (never "allowed").
 */
export function requireRole(roles: Pick<RoleStore, 'rolesOf'>, needed: Role): RequestHandler {
  return async (req, _res, next) => {
    if (!req.user) throw new HttpError(401, 'Missing bearer token');
    if (!hasRole(await roles.rolesOf(req.user.uid), needed)) throw new HttpError(403, `This needs the ${needed} role`);
    next();
  };
}
