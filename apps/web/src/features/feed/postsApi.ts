import { z } from 'zod';
import { PostSchema } from '../../types/post';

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
