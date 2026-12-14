import { createApp } from '../app.js';
import { demoVerifier } from '../auth/verifier.js';
import { createLocalBucket } from '../media/localBucket.js';
import { createMemoryRepository, type PostRepository } from '../posts/repository.js';
import type { RealtimePublisher } from '../realtime/publisher.js';

export const TEST_UID = 'demo-123e4567-e89b-12d3-a456-426614174000';
export const AUTH = `Bearer demo-token.${TEST_UID}`;
export const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);

export function testApp(overrides: { posts?: PostRepository; realtime?: RealtimePublisher } = {}) {
  const bucket = createLocalBucket({ publicBaseUrl: 'http://127.0.0.1:4000' });
  return createApp({
    verify: demoVerifier,
    storage: bucket.driver,
    posts: overrides.posts ?? createMemoryRepository(),
    corsOrigins: ['http://localhost:5173'],
    devRouter: bucket.router,
    realtime: overrides.realtime,
  });
}
