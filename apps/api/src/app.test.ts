import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { demoVerifier } from './auth/verifier.js';
import { createLocalBucket } from './media/localBucket.js';
import { createMemoryRepository } from './posts/repository.js';

export function testApp() {
  const bucket = createLocalBucket({ publicBaseUrl: 'http://127.0.0.1:4000' });
  return createApp({
    verify: demoVerifier,
    storage: bucket.driver,
    posts: createMemoryRepository(),
    corsOrigins: ['http://localhost:5173'],
    devRouter: bucket.router,
  });
}

describe('api app', () => {
  it('responds to health checks with storage and db kinds', async () => {
    const res = await request(testApp()).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, storage: 'local-dev-bucket', db: 'memory' });
  });

  it('sends security headers and no x-powered-by', async () => {
    const res = await request(testApp()).get('/api/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('only reflects allowlisted CORS origins', async () => {
    const ok = await request(testApp()).get('/api/health').set('Origin', 'http://localhost:5173');
    const bad = await request(testApp()).get('/api/health').set('Origin', 'https://evil.example');
    expect(ok.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(bad.headers['access-control-allow-origin']).toBeUndefined();
  });
});
