import { useState } from 'react';
import { Link } from 'react-router';
import type { PostProps } from '../../types/post';

/**
 * WCAG 2.2 AA post card: every action is a real <button> with an accessible
 * name and aria-pressed for toggle state (no clickable <div className="post__option">).
 */
interface EvidencePostCardProps extends PostProps {
  /** Upload progress (0–100) while the post is optimistic; omitted once the server confirmed it. */
  pendingProgress?: number | undefined;
  /** In-app route of the post's detail view; also used as the share link. */
  detailHref?: string | undefined;
}

export function EvidencePostCard({ post, pendingProgress, detailHref }: EvidencePostCardProps) {
  const pending = pendingProgress !== undefined;
  const [liked, setLiked] = useState(false);
  const [verified, setVerified] = useState(false);
  const [shared, setShared] = useState(false);

  async function share() {
    const url = detailHref ? `${location.origin}${detailHref}` : `${location.origin}/exercises/0-2#${post._id}`;
    try {
      await navigator.clipboard?.writeText(url);
    } finally {
      setShared(true);
    }
  }

  return (
    <article
      className={`post-card${pending ? ' post-card--pending' : ''}`}
      id={post._id}
      aria-labelledby={`${post._id}-author`}
      aria-busy={pending || undefined}
    >
      <header className="post-head">
        <h3 id={`${post._id}-author`}>@{post.username}</h3>
        <time dateTime={post.createdAt}>{new Date(post.createdAt).toLocaleString('vi-VN')}</time>
      </header>
      <img src={post.mediaUrl} alt={post.caption || `Evidence posted by ${post.username}`} loading="lazy" width={640} height={360} />
      <p>{post.caption}</p>
      {pending ? (
        <div className="post-pending">
          <progress className="upload-bar" max={100} value={pendingProgress} aria-label={`Upload progress for ${post.caption}`}>
            {pendingProgress}%
          </progress>
          <p className="mono muted">Posting… {pendingProgress}%</p>
        </div>
      ) : null}
      <div className="post-actions">
        <button
          type="button"
          className="post-action"
          disabled={pending}
          aria-pressed={liked}
          aria-label={liked ? 'Unlike post' : 'Like post'}
          onClick={() => setLiked((v) => !v)}
        >
          {liked ? '♥ Liked' : '♡ Like'}
        </button>
        <button
          type="button"
          className="post-action"
          disabled={pending}
          aria-pressed={verified}
          aria-label={verified ? 'Remove verification' : 'Verify evidence'}
          onClick={() => setVerified((v) => !v)}
        >
          {verified ? '✔ Verified' : 'Verify'}
        </button>
        <button type="button" className="post-action" aria-label="Copy link to post" disabled={pending} onClick={() => void share()}>
          {shared ? 'Link copied' : 'Share'}
        </button>
        {detailHref && !pending ? (
          <Link className="post-action post-open" to={detailHref} aria-label={`Open post by @${post.username}`}>
            Open
          </Link>
        ) : null}
      </div>
    </article>
  );
}
