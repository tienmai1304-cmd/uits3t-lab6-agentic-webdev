import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Dialog } from '../../components/Dialog';
import type { Post } from '../../types/post';
import { fetchPost } from './postsApi';

interface PostLightboxProps {
  /** Posts already on screen: opening one of them needs no request. */
  posts: readonly Post[];
  /** Where closing the dialog navigates back to. */
  backTo: string;
}

type Remote = { id: string; post: Post | null; error: string | null };

/** /…/post/:id — the post in a native <dialog> lightbox; Esc or × returns to the feed. */
export function PostLightbox({ posts, backTo }: PostLightboxProps) {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const local = posts.find((p) => p._id === id);
  const [remote, setRemote] = useState<Remote | null>(null);

  useEffect(() => {
    if (local) return;
    const ctrl = new AbortController();
    fetchPost(id, ctrl.signal).then(
      (post) => setRemote({ id, post, error: post ? null : 'This post does not exist or was removed.' }),
      (err: unknown) => {
        if (!ctrl.signal.aborted) setRemote({ id, post: null, error: err instanceof Error ? err.message : 'Loading failed' });
      },
    );
    return () => ctrl.abort();
  }, [id, local]);

  const fetched = remote?.id === id ? remote : null;
  const post = local ?? fetched?.post ?? null;
  const close = () => navigate(backTo);

  return (
    <Dialog open title={post ? `Evidence by @${post.username}` : 'Evidence'} onClose={close} className="lightbox">
      {post ? (
        <figure className="lightbox-figure">
          <img src={post.mediaUrl} alt={post.caption || `Evidence posted by ${post.username}`} width={1280} height={720} />
          <figcaption>
            <p>{post.caption}</p>
            <time className="mono muted" dateTime={post.createdAt}>
              {new Date(post.createdAt).toLocaleString('vi-VN')}
            </time>
          </figcaption>
        </figure>
      ) : fetched?.error ? (
        <p role="alert" className="field-error">
          {fetched.error}
        </p>
      ) : (
        <p className="mono muted">Loading post…</p>
      )}
    </Dialog>
  );
}
