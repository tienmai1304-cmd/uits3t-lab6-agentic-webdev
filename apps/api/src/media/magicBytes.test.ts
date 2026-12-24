import { describe, expect, it } from 'vitest';
import { fixture } from '../test/fixtures.js';
import { isAllowedImage, sniffImageType } from './magicBytes.js';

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

  it.each([
    ['plain.jpg', 'image/jpeg', true],
    ['progressive.jpg', 'image/jpeg', true],
    ['plain.png', 'image/png', true],
    ['lossy.webp', 'image/webp', true],
    ['lossless.webp', 'image/webp', true],
    ['plain.gif', 'image/gif', false],
    ['plain.avif', 'image/avif', false],
  ])('real encoder output: %s is %s (allowed: %s)', (name, mime, allowed) => {
    const detected = sniffImageType(fixture(name));
    expect(detected).toBe(mime);
    expect(isAllowedImage(detected!)).toBe(allowed);
  });

  it('finds AVIF among the compatible brands and does not mistake HEIC or MP4 for it', () => {
    const ftyp = (major: string, ...compatible: string[]) => {
      const box = Buffer.from(`\0\0\0\0ftyp${major}\0\0\0\0${compatible.join('')}`, 'latin1');
      box.writeUInt32BE(box.length, 0);
      return box;
    };
    expect(sniffImageType(ftyp('mif1', 'miaf', 'avif'))).toBe('image/avif');
    expect(sniffImageType(ftyp('heic', 'mif1', 'heic'))).toBeNull();
    expect(sniffImageType(ftyp('isom', 'iso2', 'mp41'))).toBeNull();
    // A brand after the end of the box is image data, not a brand.
    expect(sniffImageType(Buffer.concat([ftyp('isom'), Buffer.from('avif')]))).toBeNull();
  });
});
