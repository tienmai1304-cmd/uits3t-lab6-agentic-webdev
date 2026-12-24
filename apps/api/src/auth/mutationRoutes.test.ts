import request from 'supertest';
import { describe, expect, it } from 'vitest';
import type { Express } from 'express';
import { testApp } from '../test/testApp.js';

/**
 * Every state-changing route of the API. A new mutation route fails the
 * discovery test below until it is added here, so it cannot ship without a
 * 401 check.
 */
const MUTATIONS = [
  { method: 'post', path: '/api/v2/media/sign', body: { mimeType: 'image/png', size: 10 } },
  { method: 'post', path: '/api/v2/media/sign-cloudinary', body: {} },
  { method: 'post', path: '/api/v2/posts', body: { username: 'x', caption: 'x', mediaUrl: 'https://cdn.example.com/x.png' } },
  { method: 'patch', path: '/api/v2/posts/:id/verify', body: { verified: true } },
  { method: 'patch', path: '/api/v2/posts/:id/like', body: { liked: true } },
  { method: 'put', path: '/api/v2/moderation/posts/:id/visibility', body: { hidden: true, reason: 'spam' } },
  { method: 'put', path: '/api/v2/moderation/demo-role', body: {} },
  { method: 'post', path: '/api/v2/avatar', body: {} },
  { method: 'post', path: '/api/v2/pulse/dossiers', body: { title: 'A dossier', summary: 'Long enough summary.' } },
  { method: 'patch', path: '/api/v2/pulse/dossiers/:id', body: { title: 'New title' } },
  {
    method: 'post',
    path: '/api/v2/pulse/dossiers/:id/petition',
    body: { clientRequestId: '123e4567-e89b-42d3-a456-426614174000' },
  },
  { method: 'post', path: '/api/v2/pulse/reels/sign', body: { mimeType: 'video/mp4', size: 10 } },
  { method: 'post', path: '/api/v2/pulse/reels', body: { key: 'reels/x/1.mp4', title: 'Reel', captionsVtt: 'WEBVTT\n\n00:00.000 --> 00:01.000\nx' } },
  { method: 'delete', path: '/api/v2/pulse/dossiers/:id', body: {} },
] as const;

/** The dev bucket PUT is authenticated by its HMAC URL signature, not a bearer token (tested in localBucket.test). */
const SIGNATURE_AUTHENTICATED = new Set(['put /dev-bucket/*key']);

interface Layer {
  rawPath?: string;
  route?: { path: string; methods: Record<string, boolean> };
  handle?: { stack?: Layer[] };
}

/** Walks Express 5's router stack (mount path in layer.rawPath) and lists non-GET routes. */
function discoverMutations(app: Express): string[] {
  const found: string[] = [];
  const walk = (stack: Layer[], prefix: string) => {
    for (const layer of stack) {
      if (layer.route) {
        for (const [method, on] of Object.entries(layer.route.methods)) {
          if (on && !['get', 'head', 'options', '_all'].includes(method)) found.push(`${method} ${prefix}${layer.route.path}`.replace(/\/$/, ''));
        }
      } else if (layer.handle?.stack) {
        const mount = layer.rawPath && layer.rawPath !== '/' ? layer.rawPath : '';
        walk(layer.handle.stack, prefix + mount);
      }
    }
  };
  walk((app as unknown as { router: { stack: Layer[] } }).router.stack, '');
  return found.sort();
}

const concrete = (path: string) => path.replace(':id', 'any-post-id');

describe('every mutation route is behind the Firebase bearer guard', () => {
  it('the 401 table covers every discovered mutation route', () => {
    const discovered = discoverMutations(testApp()).filter((r) => !SIGNATURE_AUTHENTICATED.has(r));
    expect(discovered).toEqual(MUTATIONS.map((m) => `${m.method} ${m.path}`).sort());
  });

  for (const route of MUTATIONS) {
    describe(`${route.method.toUpperCase()} ${route.path}`, () => {
      it('401 without an Authorization header', async () => {
        const res = await request(testApp())[route.method](concrete(route.path)).send(route.body);
        expect(res.status).toBe(401);
        expect(res.body).toEqual({ error: 'Missing bearer token' });
      });

      it('401 with a forged or malformed token', async () => {
        for (const header of ['Bearer forged.jwt.token', 'Basic dXNlcjpwYXNz', 'Bearer', 'demo-token.demo-123e4567-e89b-12d3-a456-426614174000']) {
          const res = await request(testApp())[route.method](concrete(route.path)).set('Authorization', header).send(route.body);
          expect(res.status, header).toBe(401);
        }
      });
    });
  }
});
