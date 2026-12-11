import { z } from 'zod';

export const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type AllowedMime = (typeof ALLOWED_MIME)[number];
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
/** Presigned URLs live 2 minutes: long enough to upload 5MB, short enough to limit replay. */
export const SIGNED_URL_TTL_SECONDS = 120;

const EXT: Record<AllowedMime, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

/** Contract for POST /api/v2/media/sign. */
export const SignRequestSchema = z.object({
  mimeType: z.enum(ALLOWED_MIME),
  size: z.number().int().positive().max(MAX_UPLOAD_BYTES),
});
export type SignRequest = z.infer<typeof SignRequestSchema>;

/**
 * Object key is generated server-side from the verified uid; the client never
 * chooses a path, so it cannot overwrite someone else's object.
 */
export function buildObjectKey(uid: string, mimeType: AllowedMime, now = Date.now(), rand: string = crypto.randomUUID()): string {
  const safeUid = uid.replace(/[^a-zA-Z0-9_-]/g, '');
  return `evidence/${safeUid}/${now}-${rand}.${EXT[mimeType]}`;
}
