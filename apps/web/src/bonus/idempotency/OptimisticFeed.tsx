import { useCallback, useMemo } from 'react';
import { handleOf } from '../../features/auth/handle';
import type { SignedInSession } from '../../features/auth/SignInGate';
import { cardReactions } from '../../features/feed/cardReactions';
import type { PendingProgress } from '../../features/feed/EvidencePostCard';
import { FailedUploadsBanner } from '../../features/feed/FailedUploadsBanner';
import { PostComposer } from '../../features/feed/PostComposer';
import { POST_CREATED, POST_HIDDEN, POSTS_CHANNEL } from '../../features/feed/postsChannel';
import { PostStream } from '../../features/feed/PostStream';
import { usePosts } from '../../features/feed/usePosts';
import { useRealtimePosts } from '../../features/feed/usePusherDelta';
import { useReactions } from '../../features/feed/useReactions';
import type { SendPost } from '../../features/outbox/flushOutbox';
import { createSender } from '../../features/outbox/sendPost';
import { useOutbox, type OutboxItem } from '../../features/outbox/useOutbox';
import { realtimeMode } from '../../features/realtime';
import { demoBus } from '../../features/realtime/demoRealtime';
import { useOnline } from '../../hooks/useOnline';
import type { Post } from '../../types/post';

const cardOf = ({ record, preview }: OutboxItem, username: string): Post => ({
  _id: `temp-${record.clientRequestId}`,
  authorUid: record.uid,
  username,
  caption: record.caption,
  mediaUrl: preview,
  createdAt: record.createdAt,
  clientRequestId: record.clientRequestId,
});

function queueStatus(online: boolean, waiting: number): string {
  if (waiting === 0) return online ? 'Online. Nothing is waiting.' : 'Offline. New posts will wait on this device.';
  const posts = waiting === 1 ? '1 post is' : `${waiting} posts are`;
  return online ? `Online. ${posts} being sent.` : `Offline. ${posts} waiting for a connection.`;
}

/** The Homework 1 feed on top of the offline queue: confirmed posts plus the ones still on their way. */
export function OptimisticFeed({ client, user }: SignedInSession) {
  const username = handleOf(user);
  const online = useOnline();
  const { posts, phase, error, hasMore, loadingMore, loadMore, dispatch } = usePosts();
  const onSent = useCallback((post: Post) => dispatch({ type: 'remoteInserted', post }), [dispatch]);
  const send = useMemo<SendPost>(() => {
    const sendOnce = createSender(client, username);
    return async (record, ctx) => {
      const post = await sendOnce(record, ctx);
      // Without Pusher, replay its echo here: it comes before our own answer is processed.
      if (realtimeMode === 'demo') demoBus.emit(POSTS_CHANNEL, POST_CREATED, post);
      return post;
    };
  }, [client, username]);
  const outbox = useOutbox({ client, uid: user.uid, send, onSent });
  useRealtimePosts({
    channel: POSTS_CHANNEL,
    event: POST_CREATED,
    onPost: (post) => {
      if (!outbox.claimsEcho(post)) dispatch({ type: 'remoteInserted', post });
    },
    hiddenEvent: POST_HIDDEN,
    onHidden: (id) => dispatch({ type: 'remoteHidden', id }),
  });
  const getToken = useCallback(() => client.getIdToken(), [client]);
  const reactions = useReactions(dispatch, getToken, user.uid);

  // The server post and the record of the queue can overlap for a moment: the server post wins.
  const stored = new Set(posts.map((p) => p.clientRequestId));
  const waiting = outbox.queued.filter((i) => !stored.has(i.record.clientRequestId));
  const cards = waiting.map((i) => cardOf(i, username));
  const pending = new Map<string, PendingProgress>(
    waiting.map(({ record: { clientRequestId: id } }) => [`temp-${id}`, outbox.sending?.id === id ? outbox.sending.progress : 'queued']),
  );
  const failed = outbox.failed.map(({ record }) => ({ tempId: record.clientRequestId, draft: record, error: record.error }));

  return (
    <div className="hw1-feed">
      <p role="status" className="card card--muted outbox-status">
        {queueStatus(online, waiting.length)}
      </p>
      <div className="feed-layout">
        <div className="hw1-stream">
          <FailedUploadsBanner failed={failed} onRetry={(e) => void outbox.retry(e.tempId)} onDismiss={(e) => void outbox.discard(e.tempId)} />
          {reactions.error ? (
            <p role="alert" className="field-error">
              {reactions.error}
            </p>
          ) : null}
          {phase === 'loading' && cards.length === 0 ? (
            <p className="mono muted">Loading feed…</p>
          ) : (
            <PostStream
              posts={[...cards, ...posts]}
              pending={pending}
              detailHref={(p) => `/homework/1/post/${p._id}`}
              reactionsFor={(p) => cardReactions(p, user.uid, reactions.toggle)}
            />
          )}
          {error ? (
            <p role="alert" className="field-error">
              {error}
            </p>
          ) : null}
          {hasMore ? (
            <button type="button" className="btn btn--ghost hw1-more" onClick={() => void loadMore()} disabled={loadingMore}>
              {loadingMore ? 'Loading…' : 'Load older posts'}
            </button>
          ) : null}
        </div>
        <aside className="feed-side" aria-label="Post evidence">
          <PostComposer onSubmit={outbox.submit} />
        </aside>
      </div>
    </div>
  );
}
