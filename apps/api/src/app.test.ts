import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { testApp } from './test/testApp.js';

describe('api app', () => {
  it('responds to health checks with storage and db kinds', async () => {
    const res = await request(testApp()).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, storage: 'local-dev-bucket', db: 'memory', realtime: 'noop' });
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
