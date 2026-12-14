import { z } from 'zod';
import { PostSchema, type Post, type Reaction } from '../../types/post';

/** Contract of GET /api/v2/posts (keyset pagination). */
export const PostPageSchema = z.object({
  items: z.array(PostSchema),
  nextCursor: z.string().min(1).nullable(),
});
export type PostPage = z.infer<typeof PostPageSchema>;

export interface FetchPageOptions {
  cursor?: string | null | undefined;
  limit?: number;
  signal?: AbortSignal;
}

export type FetchPostsPage = (options: FetchPageOptions) => Promise<PostPage>;

/** GET one feed page and validate it: a malformed response throws instead of rendering garbage. */
export const fetchPostsPage: FetchPostsPage = async ({ cursor, limit, signal }) => {
  const params = new URLSearchParams();
  if (cursor) params.set('cursor', cursor);
  if (limit) params.set('limit', String(limit));
  const qs = params.size ? `?${params}` : '';
  const res = await fetch(`/api/v2/posts${qs}`, signal ? { signal } : {});
  if (!res.ok) throw new Error(`Loading the feed failed (HTTP ${res.status})`);
  const parsed = PostPageSchema.safeParse(await res.json());
  if (!parsed.success) throw new Error('The feed response did not match the Post contract');
  return parsed.data;
};

/** GET one post for the detail route (Zod-parsed); null on 404. */
export async function fetchPost(id: string, signal?: AbortSignal): Promise<Post | null> {
  const res = await fetch(`/api/v2/posts/${encodeURIComponent(id)}`, signal ? { signal } : {});
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Loading the post failed (HTTP ${res.status})`);
  const parsed = PostSchema.safeParse(await res.json());
  if (!parsed.success) throw new Error('The post response did not match the Post contract');
  return parsed.data;
}

/** PATCH /api/v2/posts/:id/{like|verify} with an absolute value (idempotent); returns the Zod-parsed post. */
export async function setReaction(token: string, id: string, reaction: Reaction, on: boolean): Promise<Post> {
  const body = reaction === 'like' ? { liked: on } : { verified: on };
  const res = await fetch(`/api/v2/posts/${encodeURIComponent(id)}/${reaction}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Saving your ${reaction === 'like' ? 'like' : 'verification'} failed (HTTP ${res.status})`);
  const parsed = PostSchema.safeParse(await res.json());
  if (!parsed.success) throw new Error('The post response did not match the Post contract');
  return parsed.data;
}
