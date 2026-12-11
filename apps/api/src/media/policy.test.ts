import { describe, expect, it } from 'vitest';
import { buildObjectKey, MAX_UPLOAD_BYTES, SignRequestSchema } from './policy.js';

describe('media policy', () => {
  it('accepts allowed MIME types up to 5MB', () => {
    expect(SignRequestSchema.safeParse({ mimeType: 'image/webp', size: MAX_UPLOAD_BYTES }).success).toBe(true);
  });

  it('rejects oversize payloads and non-image MIME types', () => {
    expect(SignRequestSchema.safeParse({ mimeType: 'image/png', size: MAX_UPLOAD_BYTES + 1 }).success).toBe(false);
    expect(SignRequestSchema.safeParse({ mimeType: 'application/x-msdownload', size: 10 }).success).toBe(false);
  });

  it('builds a server-controlled key and strips path tricks from the uid', () => {
    expect(buildObjectKey('../../etc', 'image/png', 1, 'r')).toBe('evidence/etc/1-r.png');
  });
});
