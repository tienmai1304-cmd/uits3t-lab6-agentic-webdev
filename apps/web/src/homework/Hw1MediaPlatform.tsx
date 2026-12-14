import { SignInGate } from '../features/auth/SignInGate';
import { useAuthSession } from '../features/auth/useAuthSession';
import { PostStream } from '../features/feed/PostStream';
import { SEED_STORIES } from '../features/feed/seed';
import { StoriesStrip } from '../features/feed/StoriesStrip';
import { usePosts } from '../features/feed/usePosts';
import '../features/feed/feed.css';

function Feed() {
  const { posts, phase, error, hasMore, loadingMore, loadMore } = usePosts();
  if (phase === 'loading') return <p className="mono muted">Loading feed…</p>;
  return (
    <div className="hw1-feed">
      <StoriesStrip stories={SEED_STORIES} label="Incident stories" />
      {error ? (
        <p role="alert" className="field-error">
          {error}
        </p>
      ) : null}
      <PostStream posts={posts} />
      {hasMore ? (
        <button type="button" className="btn btn--ghost hw1-more" onClick={() => void loadMore()} disabled={loadingMore}>
          {loadingMore ? 'Loading…' : 'Load older posts'}
        </button>
      ) : null}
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
        <p>Signed-in members only. Newest evidence first, 20 posts per page.</p>
      </div>
      <SignInGate client={client} user={user} ready={ready}>
        {() => <Feed />}
      </SignInGate>
    </section>
  );
}
