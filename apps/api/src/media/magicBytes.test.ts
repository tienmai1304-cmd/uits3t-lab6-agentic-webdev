import { describe, expect, it } from 'vitest';
import { sniffImageType } from './magicBytes.js';

describe('sniffImageType', () => {
  it('detects JPEG, PNG and WebP signatures', () => {
    expect(sniffImageType(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
    expect(sniffImageType(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe('image/png');
    expect(sniffImageType(Buffer.from('RIFF\0\0\0\0WEBPVP8 ', 'binary'))).toBe('image/webp');
  });

  it('returns null for executables, SVG and truncated headers', () => {
    expect(sniffImageType(Buffer.from('MZ\x90\x00', 'binary'))).toBeNull();
    expect(sniffImageType(Buffer.from('<svg xmlns='))).toBeNull();
    expect(sniffImageType(Buffer.from([0xff, 0xd8]))).toBeNull();
  });
});
