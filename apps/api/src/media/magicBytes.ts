import type { AllowedMime } from './policy.js';

const SIGNATURES: { mime: AllowedMime; test: (b: Buffer) => boolean }[] = [
  { mime: 'image/jpeg', test: (b) => b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  {
    mime: 'image/png',
    test: (b) => b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  },
  {
    mime: 'image/webp',
    test: (b) => b.length >= 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP',
  },
];

/**
 * Detects the real type from the file header. The client-supplied mimetype is
 * just a string and can be spoofed (e.g. an .exe renamed to .png).
 */
export function sniffImageType(buf: Buffer): AllowedMime | null {
  return SIGNATURES.find((s) => s.test(buf))?.mime ?? null;
}
