import type { Router } from 'express';
import type { ServerEnv } from '../config.js';
import { createLocalBucket } from './localBucket.js';
import { createS3Driver } from './s3Driver.js';
import type { StorageDriver } from './storage.js';

/** R2/S3 when all credentials exist, otherwise the dev bucket emulator. */
export function selectStorage(env: ServerEnv): { driver: StorageDriver; devRouter?: Router } {
  const { R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, CDN_BASE_URL, R2_ENDPOINT } = env;
  if (R2_BUCKET && R2_ACCESS_KEY_ID && R2_SECRET_ACCESS_KEY && CDN_BASE_URL) {
    return {
      driver: createS3Driver({
        bucket: R2_BUCKET,
        cdnBaseUrl: CDN_BASE_URL,
        accessKeyId: R2_ACCESS_KEY_ID,
        secretAccessKey: R2_SECRET_ACCESS_KEY,
        ...(R2_ENDPOINT ? { endpoint: R2_ENDPOINT } : {}),
      }),
    };
  }
  const local = createLocalBucket({ publicBaseUrl: env.PUBLIC_API_URL });
  return { driver: local.driver, devRouter: local.router };
}
