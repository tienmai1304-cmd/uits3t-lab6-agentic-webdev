import { z } from 'zod';
import { HttpError } from '../http/errors.js';

/**
 * Opaque keyset cursor for GET /api/v2/posts. It points at the last post of the
 * previous page: (createdAt, _id) is unique and matches the sort
 * { createdAt: -1, _id: -1 }, so pages never skip or repeat posts that share a
 * timestamp (offset/skip pagination does both when new posts arrive).
 */
const CursorSchema = z.object({
  t: z.iso.datetime(),
  id: z.string().min(1).max(64),
});
export type FeedCursor = z.infer<typeof CursorSchema>;

export function encodeCursor(post: { createdAt: string; _id: string }): string {
  return Buffer.from(JSON.stringify({ t: post.createdAt, id: post._id })).toString('base64url');
}

export function decodeCursor(raw: string): FeedCursor {
  let json: unknown;
  try {
    json = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
  } catch {
    throw new HttpError(400, 'Invalid cursor');
  }
  const parsed = CursorSchema.safeParse(json);
  if (!parsed.success) throw new HttpError(400, 'Invalid cursor');
  return parsed.data;
}

/** Sort order of the feed: newest first, _id breaks timestamp ties. */
export function compareFeedOrder(a: { createdAt: string; _id: string }, b: { createdAt: string; _id: string }): number {
  if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? 1 : -1;
  if (a._id === b._id) return 0;
  return a._id < b._id ? 1 : -1;
}

/** True when `post` comes strictly after the cursor in feed order. */
export function isAfterCursor(post: { createdAt: string; _id: string }, cursor: FeedCursor): boolean {
  return compareFeedOrder(post, { createdAt: cursor.t, _id: cursor.id }) > 0;
}
