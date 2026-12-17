import { describe, expect, it } from 'vitest';
import { createS3Driver } from './s3Driver.js';

describe('S3/R2 presign driver', () => {
  it('signs a short-lived PUT URL bound to content-type without contacting the network', async () => {
    const driver = createS3Driver({
      bucket: 'evidence',
      cdnBaseUrl: 'https://media.example.com/',
      endpoint: 'https://acc.r2.cloudflarestorage.com',
      accessKeyId: 'test-key',
      secretAccessKey: 'test-secret',
    });
    const out = await driver.presignPut('evidence/u1/1.png', 'image/png', 1234);
    const url = new URL(out.uploadUrl);
    expect(url.searchParams.get('X-Amz-Expires')).toBe('120');
    expect(url.searchParams.get('X-Amz-SignedHeaders')).toContain('content-type');
    expect(url.searchParams.get('X-Amz-SignedHeaders')).toContain('content-length');
    expect(out.publicUrl).toBe('https://media.example.com/evidence/u1/1.png');
    expect(driver.name).toBe('r2');
  });

  it('does not sign a checksum: at signing time the SDK only knows an empty body, so every real file would be refused', async () => {
    const driver = createS3Driver({ bucket: 'b', cdnBaseUrl: 'https://media.example.com', accessKeyId: 'test-key', secretAccessKey: 'test-secret', region: 'eu-west-1' });
    const { uploadUrl } = await driver.presignPut('reels/u1/1.mp4', 'video/mp4', 1234);
    expect([...new URL(uploadUrl).searchParams.keys()].filter((k) => k.includes('checksum'))).toEqual([]);
  });
});
