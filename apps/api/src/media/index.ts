import type { Router } from 'express';
import { cloudinaryConfig, type ServerEnv } from '../config.js';
import { createCloudinaryDriver } from './cloudinaryDriver.js';
import { createLocalBucket } from './localBucket.js';
import { createS3Driver } from './s3Driver.js';
import type { StorageDriver } from './storage.js';

/** R2/S3 when all its credentials exist, then Cloudinary, otherwise the dev bucket emulator. */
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
  const cloudinary = cloudinaryConfig(env);
  if (cloudinary) return { driver: createCloudinaryDriver(cloudinary) };
  const local = createLocalBucket({ publicBaseUrl: env.PUBLIC_API_URL });
  return { driver: local.driver, devRouter: local.router };
}
