import { z } from 'zod';
import { PostSchema, type Post } from '../../types/post';

export const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const MAX_BYTES = 5 * 1024 * 1024;

const SignResponseSchema = z.object({
  uploadUrl: z.url(),
  publicUrl: z.url(),
  key: z.string(),
  expiresIn: z.number(),
  headers: z.record(z.string(), z.string()),
  /** Present when storage expects a multipart POST (Cloudinary). */
  fields: z.record(z.string(), z.string()).optional(),
});
export type SignResponse = z.infer<typeof SignResponseSchema>;

async function readError(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as { error?: string };
    return body.error ?? `HTTP ${res.status}`;
  } catch {
    return `HTTP ${res.status}`;
  }
}

/** Client-side guard (tier 1). The server re-validates everything (tier 2). */
export function validateFile(file: File): string | null {
  if (!(ALLOWED_MIME as readonly string[]).includes(file.type)) return 'Only JPEG, PNG or WebP images are allowed';
  if (file.size > MAX_BYTES) return 'File exceeds the 5MB limit';
  return null;
}

export async function requestSignature(token: string, file: File): Promise<SignResponse> {
  const res = await fetch('/api/v2/media/sign', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ mimeType: file.type, size: file.size }),
  });
  if (!res.ok) throw new Error(`Sign failed: ${await readError(res)}`);
  return SignResponseSchema.parse(await res.json());
}

export async function createPost(token: string, input: { caption: string; mediaUrl: string; username: string }): Promise<Post> {
  const res = await fetch('/api/v2/posts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error(`Saving post failed: ${await readError(res)}`);
  return PostSchema.parse(await res.json());
}
