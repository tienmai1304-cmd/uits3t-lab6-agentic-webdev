import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { createCloudinaryDriver } from './cloudinaryDriver.js';

const NOW = 1_800_000_000_000;
const driver = createCloudinaryDriver({ cloudName: 'demo-cloud', apiKey: '1234567890', apiSecret: 'test-secret' }, () => NOW);
const sha1 = (text: string) => createHash('sha1').update(text).digest('hex');

describe('Cloudinary signed upload driver', () => {
  it('signs id, format, overwrite and timestamp the way Cloudinary documents it: sorted pairs, then the secret', async () => {
    const out = await driver.presignPut('evidence/u1/1.png', 'image/png', 1234);
    expect(out.uploadUrl).toBe('https://api.cloudinary.com/v1_1/demo-cloud/image/upload');
    expect(out.publicUrl).toBe('https://res.cloudinary.com/demo-cloud/image/upload/v1/evidence/u1/1.png');
    expect(out.expiresIn).toBe(3600);
    expect(out.fields).toEqual({
      allowed_formats: 'png',
      overwrite: 'false',
      public_id: 'evidence/u1/1',
      timestamp: '1800000000',
      api_key: '1234567890',
      signature: sha1('allowed_formats=png&overwrite=false&public_id=evidence/u1/1&timestamp=1800000000test-secret'),
    });
  });

  it('sends reels to the video endpoint and derives the same address again from the key', async () => {
    const out = await driver.presignPut('reels/u1/1.mp4', 'video/mp4', 1234);
    expect(out.uploadUrl).toBe('https://api.cloudinary.com/v1_1/demo-cloud/video/upload');
    expect(out.fields?.allowed_formats).toBe('mp4');
    expect(out.publicUrl).toBe('https://res.cloudinary.com/demo-cloud/video/upload/v1/reels/u1/1.mp4');
    expect(driver.publicUrl(out.key)).toBe(out.publicUrl);
  });

  it('never returns the API secret', async () => {
    expect(JSON.stringify(await driver.presignPut('evidence/u1/1.jpg', 'image/jpeg', 1))).not.toContain('test-secret');
  });
});
