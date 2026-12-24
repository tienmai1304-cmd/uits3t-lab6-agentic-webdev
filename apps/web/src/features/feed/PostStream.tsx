import type { Post } from '../../types/post';
import { EvidencePostCard, type CardReactions, type PendingProgress } from './EvidencePostCard';

/** Feed list keyed by the stable database _id (never the array index). */
interface PostStreamProps {
  posts: readonly Post[];
  /** _id → upload progress (or 'queued') for optimistic posts that the server has not confirmed yet. */
  pending?: ReadonlyMap<string, PendingProgress>;
  /** Builds the detail route for a post (cards then get an Open link). */
  detailHref?: (post: Post) => string;
  /** Controlled like/verify state per post (omitted for local-only toggles). */
  reactionsFor?: (post: Post) => CardReactions | undefined;
}

export function PostStream({ posts, pending, detailHref, reactionsFor }: PostStreamProps) {
  if (posts.length === 0) return <p className="muted">No evidence posted yet.</p>;
  return (
    <ol className="post-stream" aria-label="Evidence feed">
      {posts.map((post) => (
        <li key={post._id}>
          <EvidencePostCard
            post={post}
            pendingProgress={pending?.get(post._id)}
            detailHref={detailHref?.(post)}
            reactions={reactionsFor?.(post)}
          />
        </li>
      ))}
    </ol>
  );
}
