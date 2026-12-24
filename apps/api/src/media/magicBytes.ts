import { ALLOWED_MIME, type AllowedMime } from './policy.js';

/** Known only so that they can be refused by name. They are not on the allowed list. */
export const REFUSED_MIME = ['image/gif', 'image/avif'] as const;
export type DetectedMime = AllowedMime | (typeof REFUSED_MIME)[number];

const LABEL: Record<DetectedMime, string> = {
  'image/jpeg': 'JPEG',
  'image/png': 'PNG',
  'image/webp': 'WebP',
  'image/gif': 'GIF',
  'image/avif': 'AVIF',
};
export const imageLabel = (mime: DetectedMime): string => LABEL[mime];

export const isAllowedImage = (mime: DetectedMime): mime is AllowedMime => (ALLOWED_MIME as readonly string[]).includes(mime);

const ascii = (b: Buffer, start: number, end: number) => b.toString('latin1', start, end);

/**
 * AVIF is an ISO-BMFF file, like MP4 and HEIC: a `ftyp` box with a major brand at byte 8 and
 * compatible brands from byte 16 to the end of the box. Only the brands tell them apart.
 */
function isAvif(b: Buffer): boolean {
  if (b.length < 16 || ascii(b, 4, 8) !== 'ftyp') return false;
  const end = Math.min(b.readUInt32BE(0), b.length);
  const brands = [ascii(b, 8, 12)];
  for (let i = 16; i + 4 <= end; i += 4) brands.push(ascii(b, i, i + 4));
  return brands.some((brand) => brand === 'avif' || brand === 'avis');
}

const SIGNATURES: { mime: DetectedMime; test: (b: Buffer) => boolean }[] = [
  { mime: 'image/jpeg', test: (b) => b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  {
    mime: 'image/png',
    test: (b) => b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  },
  { mime: 'image/webp', test: (b) => ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 12) === 'WEBP' },
  { mime: 'image/gif', test: (b) => /^GIF8[79]a$/.test(ascii(b, 0, 6)) },
  { mime: 'image/avif', test: isAvif },
];

/**
 * Detects the real type from the file header. The client-supplied mimetype is
 * just a string and can be spoofed (e.g. an .exe renamed to .png).
 * A result is not a permission: check it with `isAllowedImage`.
 */
export function sniffImageType(buf: Buffer): DetectedMime | null {
  return SIGNATURES.find((s) => s.test(buf))?.mime ?? null;
}
