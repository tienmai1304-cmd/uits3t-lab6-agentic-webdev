import { describe, expect, it } from 'vitest';
import { loadEnv } from '../config.js';
import { selectStorage } from './index.js';

const cloudinary = { CLOUDINARY_CLOUD_NAME: 'demo-cloud', CLOUDINARY_API_KEY: '123', CLOUDINARY_API_SECRET: 'test-secret' };
const r2 = {
  R2_BUCKET: 'b',
  R2_ENDPOINT: 'https://acc.r2.cloudflarestorage.com',
  R2_ACCESS_KEY_ID: 'test-key',
  R2_SECRET_ACCESS_KEY: 'test-secret',
  CDN_BASE_URL: 'https://media.example.com',
};

describe('selectStorage', () => {
  it('uses the dev bucket without keys, and while the Cloudinary keys are incomplete', () => {
    expect(selectStorage(loadEnv({})).driver.name).toBe('local-dev-bucket');
    expect(selectStorage(loadEnv({ ...cloudinary, CLOUDINARY_API_SECRET: '' })).driver.name).toBe('local-dev-bucket');
  });

  it('uses Cloudinary with its three keys, and mounts no dev routes', () => {
    const { driver, devRouter } = selectStorage(loadEnv(cloudinary));
    expect(driver.name).toBe('cloudinary');
    expect(devRouter).toBeUndefined();
  });

  it('prefers R2 when both are configured', () => {
    expect(selectStorage(loadEnv({ ...cloudinary, ...r2 })).driver.name).toBe('r2');
  });
});
