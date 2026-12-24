import { createApp } from '../app.js';
import { demoVerifier } from '../auth/verifier.js';
import type { CloudinaryConfig } from '../media/cloudinaryDriver.js';
import { createLocalBucket } from '../media/localBucket.js';
import type { StorageDriver } from '../media/storage.js';
import { createMemoryModeration } from '../moderation/memoryStore.js';
import type { Moderation } from '../moderation/store.js';
import { createMemoryRepository, type PostRepository } from '../posts/repository.js';
import { createMemoryDossiers, type DossierRepository } from '../pulse/repository.js';
import { createMemoryReels } from '../pulse/reels.js';
import { SEED_DOSSIERS, SEED_REELS } from '../pulse/seed.js';
import type { RealtimePublisher } from '../realtime/publisher.js';

export const TEST_UID = 'demo-123e4567-e89b-12d3-a456-426614174000';
export const AUTH = `Bearer demo-token.${TEST_UID}`;
/** A second signed-in user, for ownership and one-signature-per-person checks. */
export const OTHER_UID = 'demo-223e4567-e89b-12d3-a456-426614174000';
export const OTHER_AUTH = `Bearer demo-token.${OTHER_UID}`;
export const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);

export interface TestAppOverrides {
  /** Defaults to the local dev bucket. */
  storage?: StorageDriver;
  cloudinary?: CloudinaryConfig;
  posts?: PostRepository;
  /** Defaults to an empty in-memory store, without demo roles on `demoRoles: false`. */
  moderation?: Moderation | null;
  demoRoles?: boolean;
  realtime?: RealtimePublisher;
  dossiers?: DossierRepository;
  moderatorUids?: readonly string[];
  changeStreamActive?: () => boolean;
  postsStreamActive?: () => boolean;
  signLimit?: { limit: number; windowSeconds: number };
}

export function testApp(overrides: TestAppOverrides = {}) {
  const bucket = createLocalBucket({ publicBaseUrl: 'http://127.0.0.1:4000' });
  return createApp({
    verify: demoVerifier,
    storage: overrides.storage ?? bucket.driver,
    cloudinary: overrides.cloudinary,
    posts: overrides.posts ?? createMemoryRepository(),
    corsOrigins: ['http://localhost:5173'],
    moderation: overrides.moderation === undefined ? createMemoryModeration() : overrides.moderation,
    demoRoles: overrides.demoRoles ?? true,
    devRouter: bucket.router,
    realtime: overrides.realtime,
    dossiers: overrides.dossiers ?? createMemoryDossiers({ seed: SEED_DOSSIERS }),
    reels: createMemoryReels({ seed: SEED_REELS }),
    moderatorUids: overrides.moderatorUids,
    changeStreamActive: overrides.changeStreamActive,
    postsStreamActive: overrides.postsStreamActive,
    signLimit: overrides.signLimit,
  });
}
