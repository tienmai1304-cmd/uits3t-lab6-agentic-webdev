import { useState } from 'react';
import type { PostProps } from '../../types/post';

/**
 * WCAG 2.2 AA post card: every action is a real <button> with an accessible
 * name and aria-pressed for toggle state (no clickable <div className="post__option">).
 */
export function EvidencePostCard({ post }: PostProps) {
  const [liked, setLiked] = useState(false);
  const [verified, setVerified] = useState(false);
  const [shared, setShared] = useState(false);

  async function share() {
    const url = `${location.origin}/exercises/0-2#${post._id}`;
    try {
      await navigator.clipboard?.writeText(url);
    } finally {
      setShared(true);
    }
  }

  return (
    <article className="post-card" id={post._id} aria-labelledby={`${post._id}-author`}>
      <header className="post-head">
        <h3 id={`${post._id}-author`}>@{post.username}</h3>
        <time dateTime={post.createdAt}>{new Date(post.createdAt).toLocaleString('vi-VN')}</time>
      </header>
      <img src={post.mediaUrl} alt={post.caption || `Evidence posted by ${post.username}`} loading="lazy" width={640} height={360} />
      <p>{post.caption}</p>
      <div className="post-actions">
        <button
          type="button"
          className="post-action"
          aria-pressed={liked}
          aria-label={liked ? 'Unlike post' : 'Like post'}
          onClick={() => setLiked((v) => !v)}
        >
          {liked ? '♥ Liked' : '♡ Like'}
        </button>
        <button
          type="button"
          className="post-action"
          aria-pressed={verified}
          aria-label={verified ? 'Remove verification' : 'Verify evidence'}
          onClick={() => setVerified((v) => !v)}
        >
          {verified ? '✔ Verified' : 'Verify'}
        </button>
        <button type="button" className="post-action" aria-label="Copy link to post" onClick={() => void share()}>
          {shared ? 'Link copied' : 'Share'}
        </button>
      </div>
    </article>
  );
}
