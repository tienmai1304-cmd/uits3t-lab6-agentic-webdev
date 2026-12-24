import express from 'express';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { errorHandler } from '../http/errors.js';
import { createMemoryModeration } from '../moderation/memoryStore.js';
import type { RoleStore } from '../moderation/store.js';
import { AUTH, TEST_UID } from '../test/testApp.js';
import { requireAuth } from './requireAuth.js';
import { requireRole } from './requireRole.js';
import { demoVerifier } from './verifier.js';

afterEach(() => vi.restoreAllMocks());

function appWith(roles: Pick<RoleStore, 'rolesOf'>) {
  const app = express();
  app.get('/secret', requireAuth(demoVerifier), requireRole(roles, 'moderator'), (_req, res) => void res.json({ ok: true }));
  app.get('/unguarded', requireRole(roles, 'moderator'), (_req, res) => void res.json({ ok: true }));
  return app.use(errorHandler);
}
const get = (roles: Pick<RoleStore, 'rolesOf'>, path = '/secret') => request(appWith(roles)).get(path).set('Authorization', AUTH);

describe('requireRole', () => {
  it('401 before 403, and 401 when somebody forgets requireAuth', async () => {
    const { roles } = createMemoryModeration();
    await request(appWith(roles)).get('/secret').expect(401);
    await get(roles, '/unguarded').expect(401);
  });

  it('403 without a role and for a lower one, 200 for moderator and admin', async () => {
    for (const [role, status] of [['member', 403], ['moderator', 200], ['admin', 200]] as const) {
      const { roles } = createMemoryModeration();
      await get(roles).expect(403);
      await roles.grant(TEST_UID, role);
      await get(roles).expect(status);
    }
  });

  it('a revoked role stops working on the next request', async () => {
    const { roles } = createMemoryModeration();
    await roles.grant(TEST_UID, 'moderator');
    await get(roles).expect(200);
    await roles.revoke(TEST_UID, 'moderator');
    await get(roles).expect(403);
  });

  it('a database error never lets anybody in', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await get({ rolesOf: () => Promise.reject(new Error('connection refused at 10.0.0.1')) }).expect(500);
    expect(res.text).not.toContain('10.0.0.1');
  });
});
