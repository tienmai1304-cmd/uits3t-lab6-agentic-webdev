import { useState } from 'react';
import { Link } from 'react-router';
import type { PostProps, Reaction } from '../../types/post';

/** Controlled reactions (HW1): state comes from the server post, clicks go to the parent. */
export interface CardReactions {
  liked: boolean;
  verified: boolean;
  likeCount: number;
  verifyCount: number;
  onToggle: (reaction: Reaction) => void;
}

export type PendingProgress = number | 'queued';

interface EvidencePostCardProps extends PostProps {
  /** Upload progress (0–100) while the post is optimistic, or 'queued' while it waits for a connection; omitted once the server confirmed it. */
  pendingProgress?: PendingProgress | undefined;
  /** In-app route of the post's detail view; also used as the share link. */
  detailHref?: string | undefined;
  /** Omit for the local-only toggles of Exercise 0.2. */
  reactions?: CardReactions | undefined;
}

/**
 * WCAG 2.2 AA post card: every action is a real <button> with an accessible
 * name and aria-pressed for toggle state (no clickable <div className="post__option">).
 * Toggle names stay constant ("Like post"); state is conveyed by aria-pressed only,
 * so screen readers do not hear a renamed button plus a pressed state.
 */
export function EvidencePostCard({ post, pendingProgress, detailHref, reactions }: EvidencePostCardProps) {
  const pending = pendingProgress !== undefined;
  const [localLiked, setLocalLiked] = useState(false);
  const [localVerified, setLocalVerified] = useState(false);
  const [shared, setShared] = useState(false);
  const liked = reactions ? reactions.liked : localLiked;
  const verified = reactions ? reactions.verified : localVerified;
  const toggleLike = () => (reactions ? reactions.onToggle('like') : setLocalLiked((v) => !v));
  const toggleVerify = () => (reactions ? reactions.onToggle('verify') : setLocalVerified((v) => !v));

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
      aria-busy={typeof pendingProgress === 'number' || undefined}
    >
      <header className="post-head">
        <h3 id={`${post._id}-author`}>@{post.username}</h3>
        <time dateTime={post.createdAt}>{new Date(post.createdAt).toLocaleString('vi-VN')}</time>
      </header>
      <img src={post.mediaUrl} alt={post.caption || `Evidence posted by ${post.username}`} loading="lazy" width={640} height={360} />
      <p>{post.caption}</p>
      {pendingProgress === 'queued' ? (
        <p className="post-queued">
          <strong className="post-queued-badge">Pending sync</strong> Saved on this device, not sent yet.
        </p>
      ) : null}
      {typeof pendingProgress === 'number' ? (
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
          aria-label="Like post"
          onClick={toggleLike}
        >
          <span aria-hidden="true">{liked ? '♥' : '♡'}</span> Like
        </button>
        <button
          type="button"
          className="post-action"
          disabled={pending}
          aria-pressed={verified}
          aria-label="Verify evidence"
          onClick={toggleVerify}
        >
          <span aria-hidden="true">{verified ? '✔' : '○'}</span> Verify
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
      {reactions ? (
        <p className="post-stats mono">
          {reactions.likeCount} {reactions.likeCount === 1 ? 'like' : 'likes'} · {reactions.verifyCount}{' '}
          {reactions.verifyCount === 1 ? 'verification' : 'verifications'}
        </p>
      ) : null}
    </article>
  );
}
