import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { errorHandler } from '../http/errors.js';
import { requireAuth } from './requireAuth.js';
import { chainVerifiers, demoVerifier } from './verifier.js';

const UID = 'demo-123e4567-e89b-12d3-a456-426614174000';

function app() {
  const a = express();
  a.get('/me', requireAuth(chainVerifiers(demoVerifier)), (req, res) => {
    res.json({ uid: req.user?.uid });
  });
  a.use(errorHandler);
  return a;
}

describe('requireAuth', () => {
  it('returns 401 without Authorization header', async () => {
    const res = await request(app()).get('/me');
    expect(res.status).toBe(401);
    expect(res.body.error).toBe('Missing bearer token');
  });

  it('returns 401 for a forged token', async () => {
    const res = await request(app()).get('/me').set('Authorization', 'Bearer demo-token.admin');
    expect(res.status).toBe(401);
  });

  it('attaches the verified user for a valid token', async () => {
    const res = await request(app()).get('/me').set('Authorization', `Bearer demo-token.${UID}`);
    expect(res.status).toBe(200);
    expect(res.body.uid).toBe(UID);
  });
});
