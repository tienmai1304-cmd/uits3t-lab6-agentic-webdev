import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { AUTH, testApp } from '../test/testApp.js';

const ALLOWED = 'http://localhost:5173'; // see testApp
const corsHeaders = (headers: Record<string, unknown>) => Object.keys(headers).filter((h) => h.startsWith('access-control-'));

describe('CORS allowlist', () => {
  it('an allowed origin is echoed, never "*", and credentials are not enabled', async () => {
    const res = await request(testApp()).get('/api/health').set('Origin', ALLOWED).expect(200);
    expect(res.headers['access-control-allow-origin']).toBe(ALLOWED);
    expect(res.headers['access-control-allow-credentials']).toBeUndefined();
  });

  it.each([
    'https://evil.example',
    'null',
    'http://localhost:5173.evil.example',
    'https://localhost:5173',
    'http://localhost:51730',
    'http://LOCALHOST:5173',
    'http://localhost:5173/',
  ])('unknown origin %s gets no CORS header at all', async (origin) => {
    const res = await request(testApp()).get('/api/health').set('Origin', origin).expect(200);
    expect(corsHeaders(res.headers)).toEqual([]);
  });

  it('a request without Origin (curl, same origin) works and gets no CORS header', async () => {
    const res = await request(testApp()).get('/api/health').expect(200);
    expect(corsHeaders(res.headers)).toEqual([]);
  });

  it('an error answer carries the header too, so the web app can read the message', async () => {
    const res = await request(testApp()).get('/api/v2/posts/nope').set('Origin', ALLOWED).expect(404);
    expect(res.headers['access-control-allow-origin']).toBe(ALLOWED);
  });
});

describe('preflight', () => {
  const preflight = (origin?: string) => {
    const req = request(testApp()).options('/api/v2/posts').set('Access-Control-Request-Method', 'POST');
    return (origin ? req.set('Origin', origin) : req).set('Access-Control-Request-Headers', 'authorization, content-type').set('Authorization', AUTH);
  };

  it('allows the methods and headers the web app uses, for an allowed origin', async () => {
    const res = await preflight(ALLOWED).expect(204);
    expect(res.headers['access-control-allow-origin']).toBe(ALLOWED);
    expect(res.headers['access-control-allow-headers']).toBe('Authorization, Content-Type');
    for (const method of ['GET', 'POST', 'PATCH', 'DELETE']) expect(res.headers['access-control-allow-methods']).toContain(method);
  });

  it.each([['an unknown origin', 'https://evil.example'], ['no origin', undefined]])('allows nothing for %s', async (_name, origin) => {
    const res = await preflight(origin).expect(204);
    expect(corsHeaders(res.headers)).toEqual([]);
  });
});

describe('Vary: Origin', () => {
  it.each([
    ['allowed', ALLOWED],
    ['unknown', 'https://evil.example'],
    ['missing', undefined],
  ])('is sent for an %s origin, so a cache never reuses the answer for another one', async (_name, origin) => {
    for (const [method, path] of [['get', '/api/health'], ['options', '/api/v2/posts'], ['get', '/nothing-here']] as const) {
      const req = request(testApp())[method](path);
      const res = await (origin ? req.set('Origin', origin) : req);
      expect(res.headers.vary, `${method} ${path}`).toMatch(/\bOrigin\b/);
    }
  });
});
