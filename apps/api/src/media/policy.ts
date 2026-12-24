import { z } from 'zod';

export const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type AllowedMime = (typeof ALLOWED_MIME)[number];
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
/** Presigned URLs live 2 minutes: long enough to upload 5MB, short enough to limit replay. */
export const SIGNED_URL_TTL_SECONDS = 120;

const EXT: Record<AllowedMime, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

/** Handcam reels (S3T Pulse). MP4 only: it is the one container every browser and phone camera shares. */
export const REEL_MIME = 'video/mp4';
export const MAX_REEL_BYTES = 50 * 1024 * 1024;
export type UploadMime = AllowedMime | typeof REEL_MIME;

/** Contract for POST /api/v2/pulse/reels/sign. */
export const ReelSignRequestSchema = z.object({
  mimeType: z.literal(REEL_MIME),
  size: z.number().int().positive().max(MAX_REEL_BYTES),
});

/** Contract for POST /api/v2/media/sign. */
export const SignRequestSchema = z.object({
  mimeType: z.enum(ALLOWED_MIME),
  size: z.number().int().positive().max(MAX_UPLOAD_BYTES),
});
export type SignRequest = z.infer<typeof SignRequestSchema>;

const safeSegment = (uid: string) => uid.replace(/[^a-zA-Z0-9_-]/g, '');

const evidencePrefix = (uid: string) => `evidence/${safeSegment(uid)}/`;
/** The file names made by `buildObjectKey`: time, random part, extension. */
const EVIDENCE_FILE = /^\d+-[\w-]+\.(?:jpg|png|webp)$/;

/** Every reel object of a user lives under this prefix; saving a reel checks the key against it. */
export const reelPrefix = (uid: string) => `reels/${safeSegment(uid)}/`;

export function buildReelKey(uid: string, now = Date.now(), rand: string = crypto.randomUUID()): string {
  return `${reelPrefix(uid)}${now}-${rand}.mp4`;
}

/**
 * Object key is generated server-side from the verified uid; the client never
 * chooses a path, so it cannot overwrite someone else's object.
 */
export function buildObjectKey(uid: string, mimeType: AllowedMime, now = Date.now(), rand: string = crypto.randomUUID()): string {
  return `${evidencePrefix(uid)}${now}-${rand}.${EXT[mimeType]}`;
}

/**
 * True only for an address this server hands out for an evidence image of `uid`. The address is
 * rebuilt from the file name and compared as a whole, so another host, another folder, "..",
 * a query string or a fragment can never match, whatever the storage driver is.
 */
export function isOwnEvidenceUrl(url: string, uid: string, publicUrl: (key: string) => string): boolean {
  const file = url.slice(url.lastIndexOf('/') + 1);
  return EVIDENCE_FILE.test(file) && url === publicUrl(evidencePrefix(uid) + file);
}
