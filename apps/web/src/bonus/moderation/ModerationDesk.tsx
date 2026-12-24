import { useCallback, useState } from 'react';
import { Link } from 'react-router';
import type { SignedInSession } from '../../features/auth/SignInGate';
import { useResource } from '../../pulse/hooks/useResource';
import { fetchAccess, fetchLog, fetchPosts, setVisibility, takeDemoRole, type LogEntry, type ModeratedPage, type ModeratedPost } from './api';
import { ReasonDialog } from './ReasonDialog';

type WithToken = <T>(run: (token: string) => Promise<T>) => Promise<T>;

const when = (iso: string) => new Date(iso).toLocaleString('vi-VN');
const messageOf = (err: unknown) => (err instanceof Error ? err.message : 'That did not work. Try again.');

function LoadError({ message, what, onRetry }: { message: string; what: string; onRetry: () => void }) {
  return (
    <div role="alert">
      <p className="field-error">{message}</p>
      <button type="button" className="btn btn--ghost btn--small" onClick={onRetry}>
        Load {what} again
      </button>
    </div>
  );
}

function PostRow({ post, onChange }: { post: ModeratedPost; onChange: (post: ModeratedPost) => void }) {
  return (
    <li className="card mod-post">
      <img src={post.mediaUrl} alt="" width={96} height={72} loading="lazy" />
      <div className="mod-post-text">
        <h4>{post.caption}</h4>
        <p className="mono muted">
          @{post.username} · <time dateTime={post.createdAt}>{when(post.createdAt)}</time>
        </p>
        {post.hidden ? <p className="mod-badge">Hidden</p> : null}
      </div>
      <button type="button" className="btn btn--ghost btn--small" aria-label={`${post.hidden ? 'Restore' : 'Hide'} “${post.caption}”`} onClick={() => onChange(post)}>
        {post.hidden ? 'Restore' : 'Hide'}
      </button>
    </li>
  );
}

const ACTION = { post_hide: 'Hidden', post_restore: 'Restored', post_change_failed: 'Failed' } as const;

function LogTable({ entries, uid }: { entries: readonly LogEntry[]; uid: string }) {
  if (entries.length === 0) return <p className="muted">Nothing has been moderated yet.</p>;
  return (
    <div className="mod-scroll" role="region" aria-labelledby="mod-log-caption" tabIndex={0}>
      <table className="mod-table mod-log">
        <caption id="mod-log-caption">Newest first, the last {entries.length} entries</caption>
        <thead>
          <tr>
            <th scope="col">Time</th>
            <th scope="col">Action</th>
            <th scope="col">Reason</th>
            <th scope="col">Moderator</th>
            <th scope="col">Post</th>
          </tr>
        </thead>
        <tbody>
          {entries.map((e) => (
            <tr key={e.id}>
              <td>
                <time dateTime={e.actionTimestamp}>{when(e.actionTimestamp)}</time>
              </td>
              <td>{ACTION[e.action]}</td>
              <td className="mod-reason">{e.reason}</td>
              <td className="mono">{e.actorUid === uid ? 'You' : e.actorUid}</td>
              <td className="mono">{e.targetId}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Workspace({ uid, withToken }: { uid: string; withToken: WithToken }) {
  const posts = useResource<ModeratedPage>('moderation-posts', (signal) => withToken((t) => fetchPosts(t, null, signal)));
  const log = useResource('moderation-log', (signal) => withToken((t) => fetchLog(t, signal)));
  const [target, setTarget] = useState<ModeratedPost | null>(null);
  const [status, setStatus] = useState('');
  const [more, setMore] = useState<{ busy: boolean; error: string | null }>({ busy: false, error: null });
  const page = posts.resource.data;

  async function change(post: ModeratedPost, reason: string) {
    const hidden = !post.hidden;
    try {
      const updated = await withToken((t) => setVisibility(t, post._id, hidden, reason));
      if (page) posts.replace({ ...page, items: page.items.map((p) => (p._id === updated._id ? updated : p)) });
      setTarget(null);
      setStatus(`“${post.caption}” is ${hidden ? 'hidden from every feed' : 'visible again'}.`);
    } finally {
      // Also after a failure: the log has an entry for that too.
      withToken((t) => fetchLog(t)).then(log.replace, log.reload);
    }
  }

  async function loadMore() {
    if (!page?.nextCursor) return;
    setMore({ busy: true, error: null });
    try {
      const next = await withToken((t) => fetchPosts(t, page.nextCursor));
      const known = new Set(page.items.map((p) => p._id));
      posts.replace({ items: [...page.items, ...next.items.filter((p) => !known.has(p._id))], nextCursor: next.nextCursor });
      setMore({ busy: false, error: null });
    } catch (err) {
      setMore({ busy: false, error: messageOf(err) });
    }
  }

  return (
    <div className="mod-desk">
      <p role="status" className="mod-status">
        {status}
      </p>
      <section aria-labelledby="mod-posts-title">
        <h3 id="mod-posts-title">Posts</h3>
        {posts.resource.status === 'loading' ? <p className="mono muted">Loading posts…</p> : null}
        {posts.resource.status === 'error' ? <LoadError message={posts.resource.error} what="posts" onRetry={posts.reload} /> : null}
        {page?.items.length === 0 ? (
          <p>
            There are no posts yet. <Link to="/homework/1">Post one in Homework 1</Link>, then come back.
          </p>
        ) : null}
        {page && page.items.length > 0 ? (
          <ul className="mod-posts" aria-label="Posts to moderate">
            {page.items.map((p) => (
              <PostRow key={p._id} post={p} onChange={setTarget} />
            ))}
          </ul>
        ) : null}
        {page?.nextCursor ? (
          <button type="button" className="btn btn--ghost" disabled={more.busy} onClick={() => void loadMore()}>
            {more.busy ? 'Loading…' : 'Load older posts'}
          </button>
        ) : null}
        {more.error ? (
          <p role="alert" className="field-error">
            {more.error}
          </p>
        ) : null}
      </section>
      <section aria-labelledby="mod-log-title">
        <h3 id="mod-log-title">Moderation log</h3>
        {log.resource.status === 'loading' ? <p className="mono muted">Loading log…</p> : null}
        {log.resource.status === 'error' ? <LoadError message={log.resource.error} what="the log" onRetry={log.reload} /> : null}
        {log.resource.data ? <LogTable entries={log.resource.data} uid={uid} /> : null}
      </section>
      <ReasonDialog post={target} onClose={() => setTarget(null)} onSubmit={change} />
    </div>
  );
}

/** Asks the API what this account may do. Hiding the tools here is a courtesy; the API checks every request. */
export function ModerationDesk({ client, user }: SignedInSession) {
  const withToken = useCallback<WithToken>(
    async (run) => {
      const token = await client.getIdToken();
      if (!token) throw new Error('Your session expired. Sign in again.');
      return run(token);
    },
    [client],
  );
  const { resource, reload } = useResource('moderation-access', (signal) => withToken((t) => fetchAccess(t, signal)));
  const [demo, setDemo] = useState<{ busy: boolean; error: string | null }>({ busy: false, error: null });

  if (resource.status === 'loading') return <p className="mono muted">Loading your roles…</p>;
  if (resource.status === 'error') return <LoadError message={resource.error} what="your roles" onRetry={reload} />;
  const access = resource.data;
  if (!access.configured) return <p className="card card--muted">Moderation is switched off on this server: it has no PostgreSQL database.</p>;
  if (access.canModerate) return <Workspace uid={user.uid} withToken={withToken} />;

  async function becomeModerator() {
    setDemo({ busy: true, error: null });
    try {
      await withToken(takeDemoRole);
      setDemo({ busy: false, error: null });
      reload();
    } catch (err) {
      setDemo({ busy: false, error: messageOf(err) });
    }
  }

  return (
    <div className="card card--muted mod-no-role">
      <p>Your account may not moderate. Without the role, the server refuses these requests, whatever the page shows.</p>
      {access.demoRoles ? (
        <button type="button" className="btn btn--accent" disabled={demo.busy} onClick={() => void becomeModerator()}>
          Become a moderator in this demo
        </button>
      ) : (
        <p>
          An administrator can give you the role. Your user id: <code>{user.uid}</code>
        </p>
      )}
      {demo.error ? (
        <p role="alert" className="field-error">
          {demo.error}
        </p>
      ) : null}
    </div>
  );
}
