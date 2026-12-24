import { useCallback } from 'react';
import { Route, Routes } from 'react-router';
import type { AuthUser } from '../features/auth';
import { SignInGate, type SignedInSession } from '../features/auth/SignInGate';
import { useAuthSession } from '../features/auth/useAuthSession';
import type { CardReactions } from '../features/feed/EvidencePostCard';
import { FailedUploadsBanner } from '../features/feed/FailedUploadsBanner';
import { hasReacted } from '../features/feed/feedReducer';
import { PostComposer } from '../features/feed/PostComposer';
import { PostLightbox } from '../features/feed/PostLightbox';
import { PostStream } from '../features/feed/PostStream';
import { SEED_STORIES } from '../features/feed/seed';
import { StoriesStrip } from '../features/feed/StoriesStrip';
import { useOptimisticPublish, type Publish } from '../features/feed/useOptimisticPublish';
import { usePosts } from '../features/feed/usePosts';
import { useRealtimePosts } from '../features/feed/usePusherDelta';
import { useReactions } from '../features/feed/useReactions';
import { realtimeMode } from '../features/realtime';
import { demoBus } from '../features/realtime/demoRealtime';
import { publishPost } from '../features/media/publishPost';
import type { Post } from '../types/post';
import '../features/feed/feed.css';
import '../features/media/media.css';

const BASE = '/homework/1';

/** Must match apps/api/src/realtime/publisher.ts. */
const POSTS_CHANNEL = 'posts';
const POST_CREATED = 'post.created';

/** Public handle sent with each post (the API caps it at 40 characters). */
export function handleOf(user: AuthUser): string {
  return (user.displayName || user.email.split('@')[0] || 'member').slice(0, 40);
}

function Feed({ client, user }: SignedInSession) {
  const { view, phase, error, hasMore, loadingMore, loadMore, dispatch } = usePosts();
  // Delta sync: the API publishes post.created after every insert; dedupe happens in feedReducer.
  useRealtimePosts({ channel: POSTS_CHANNEL, event: POST_CREATED, onPost: (post) => dispatch({ type: 'remoteInserted', post }) });

  const publish: Publish = async (draft, hooks, clientRequestId) => {
    const token = await client.getIdToken();
    if (!token) throw new Error('Your session expired. Sign in again.');
    const post = await publishPost(token, { file: draft.file, caption: draft.caption, username: handleOf(user), clientRequestId }, hooks);
    // Demo mode: the API cannot reach the in-browser bus, so replay the echo Pusher would deliver
    // (it arrives before our own confirm and is dropped, because its clientRequestId is still pending here).
    if (realtimeMode === 'demo') demoBus.emit(POSTS_CHANNEL, POST_CREATED, post);
    return post;
  };
  const { submit, retry, dismiss } = useOptimisticPublish(dispatch, publish, { uid: user.uid, username: handleOf(user) });
  const getToken = useCallback(() => client.getIdToken(), [client]);
  const reactions = useReactions(dispatch, getToken, user.uid);
  const reactionsFor = (post: Post): CardReactions => ({
    liked: hasReacted(post, 'like', user.uid),
    verified: hasReacted(post, 'verify', user.uid),
    likeCount: post.likedBy?.length ?? 0,
    verifyCount: post.verifiedBy?.length ?? 0,
    onToggle: (reaction) => void reactions.toggle(post, reaction),
  });

  return (
    <div className="hw1-feed">
      <StoriesStrip stories={SEED_STORIES} label="Incident stories" />
      <div className="feed-layout">
        <div className="hw1-stream">
          <FailedUploadsBanner failed={view.failed} onRetry={retry} onDismiss={dismiss} />
          {reactions.error ? (
            <p role="alert" className="field-error">
              {reactions.error}
            </p>
          ) : null}
          {phase === 'loading' ? <p className="mono muted">Loading feed…</p> : <PostStream
              posts={view.posts}
              pending={view.pending}
              detailHref={(p) => `${BASE}/post/${p._id}`}
              reactionsFor={reactionsFor}
            />}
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
          <PostComposer onSubmit={submit} />
        </aside>
      </div>
      <Routes>
        <Route path="post/:id" element={<PostLightbox posts={view.posts} backTo={BASE} />} />
      </Routes>
    </div>
  );
}

export default function Hw1MediaPlatform() {
  const { client, user, ready } = useAuthSession();
  return (
    <section aria-labelledby="hw1-feed">
      <div className="section-head">
        <h2 id="hw1-feed">
          <span className="tag">Evidence feed</span>
        </h2>
        <p>
          Signed-in members only. Newest first, 20 per page; images go straight to the bucket. Realtime:{' '}
          <code>{realtimeMode}</code>.
        </p>
      </div>
      <SignInGate client={client} user={user} ready={ready}>
        {(session) => <Feed {...session} />}
      </SignInGate>
    </section>
  );
}
