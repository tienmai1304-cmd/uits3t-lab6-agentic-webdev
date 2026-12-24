import { z } from 'zod';
import { ApiError } from '../../lib/http';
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

async function postJson(url: string, token: string, body: unknown, failure: string, signal?: AbortSignal): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
      ...(signal ? { signal } : {}),
    });
  } catch (err) {
    if (signal?.aborted) throw err;
    throw new ApiError(0, 'The API did not answer. Check your connection and try again.');
  }
  if (!res.ok) throw new ApiError(res.status, `${failure}: ${await readError(res)}`);
  return res;
}

export async function requestSignature(token: string, file: Blob, signal?: AbortSignal): Promise<SignResponse> {
  const res = await postJson('/api/v2/media/sign', token, { mimeType: file.type, size: file.size }, 'Sign failed', signal);
  return SignResponseSchema.parse(await res.json());
}

export interface NewPost {
  caption: string;
  mediaUrl: string;
  username: string;
  /** Must stay the same when one user action is retried: the server stores it once. */
  clientRequestId?: string | undefined;
}

export async function createPost(token: string, input: NewPost, signal?: AbortSignal): Promise<Post> {
  const res = await postJson('/api/v2/posts', token, input, 'Saving post failed', signal);
  return PostSchema.parse(await res.json());
}
