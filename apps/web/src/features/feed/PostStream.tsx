import type { Post } from '../../types/post';
import { EvidencePostCard } from './EvidencePostCard';

/** Feed list keyed by the stable database _id (never the array index). */
export function PostStream({ posts }: { posts: readonly Post[] }) {
  if (posts.length === 0) return <p className="muted">No evidence posted yet.</p>;
  return (
    <ol className="post-stream" aria-label="Evidence feed">
      {posts.map((post) => (
        <li key={post._id}>
          <EvidencePostCard post={post} />
        </li>
      ))}
    </ol>
  );
}
