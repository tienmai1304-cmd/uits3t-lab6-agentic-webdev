import { useRef, useState } from 'react';
import { LegacyCompare } from '../components/LegacyCompare';
import { EvidenceUploadForm } from '../features/feed/EvidenceUploadForm';
import { PostStream } from '../features/feed/PostStream';
import { StoriesStrip } from '../features/feed/StoriesStrip';
import { makeIncomingPost, SEED_POSTS, SEED_STORIES } from '../features/feed/seed';
import { usePusherDelta } from '../features/feed/usePusherDelta';
import { realtimeMode } from '../features/realtime';
import { demoBus } from '../features/realtime/demoRealtime';
import { postFormData } from '../lib/http';
import type { Post } from '../types/post';
import '../features/feed/feed.css';

export default function Ex02FeedHygiene() {
  const { posts, rejected, addLocal } = usePusherDelta(SEED_POSTS);
  const lastPushed = useRef<Post | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const note = (m: string) => setLog((l) => [m, ...l].slice(0, 6));

  function broadcast(kind: 'new' | 'duplicate' | 'invalid') {
    if (kind === 'invalid') {
      demoBus.emit('posts', 'inserted', { _id: 'bad', caption: 42 });
      note('Pushed an invalid payload → rejected by PostSchema.safeParse');
      return;
    }
    const doc = kind === 'duplicate' && lastPushed.current ? lastPushed.current : makeIncomingPost();
    lastPushed.current = doc;
    demoBus.emit('posts', 'inserted', doc);
    note(kind === 'duplicate' ? `Re-pushed ${doc._id} → ignored (same _id)` : `Pushed ${doc._id} → prepended`);
  }

  async function submit(data: FormData) {
    const file = data.get('media') as File;
    try {
      await postFormData('/api/v2/evidence', data);
      note('Sent FormData to /api/v2/evidence');
    } catch {
      note('API offline → added locally with an object URL (demo mode)');
    }
    addLocal({
      _id: `local-${crypto.randomUUID()}`,
      authorUid: 'me',
      username: 'you',
      caption: String(data.get('caption')),
      mediaUrl: URL.createObjectURL(file),
      createdAt: new Date().toISOString(),
    });
  }

  return (
    <>
      <section aria-labelledby="ex02-feed">
        <div className="section-head">
          <h2 id="ex02-feed">
            <span className="tag">Evidence feed</span>
          </h2>
          <p>
            Realtime: <code>{realtimeMode}</code>. Use the controls to simulate Pusher broadcasts and watch the delta
            merge.
          </p>
        </div>
        <StoriesStrip stories={SEED_STORIES} />
        <div className="feed-layout">
          <div>
            <PostStream posts={posts} />
          </div>
          <aside className="feed-side" aria-label="Feed controls">
            <EvidenceUploadForm onSubmit={submit} />
            {realtimeMode === 'demo' ? (
              <div className="card card--dark sim">
                <h3>Simulate broadcast</h3>
                <div className="sim-actions">
                  <button type="button" className="btn btn--accent btn--small" onClick={() => broadcast('new')}>
                    New post
                  </button>
                  <button type="button" className="btn btn--ghost btn--small sim-ghost" onClick={() => broadcast('duplicate')}>
                    Duplicate _id
                  </button>
                  <button type="button" className="btn btn--ghost btn--small sim-ghost" onClick={() => broadcast('invalid')}>
                    Invalid payload
                  </button>
                </div>
                <p className="mono sim-stats">
                  posts: {posts.length} · rejected: {rejected}
                </p>
                <ul className="sim-log mono" aria-live="polite">
                  {log.map((l, i) => (
                    <li key={`${i}-${l}`}>{l}</li>
                  ))}
                </ul>
              </div>
            ) : null}
          </aside>
        </div>
      </section>

      <section aria-labelledby="ex02-audit">
        <div className="section-head">
          <h2 id="ex02-audit">
            <span className="tag">Audit</span>
          </h2>
          <p>Legacy Lab 6 p.23, p.27, p.29 and their replacements.</p>
        </div>
        <LegacyCompare
          legacy={[
            "import FormData from 'form-data' (Node-only) + hand-written multipart boundary header",
            'postDat typo → ReferenceError on submit (p.27)',
            'posts.map(post => <Post … />) without key (p.23)',
            'Full /posts refetch on every Pusher event',
            'console.log inside JSX ternaries; clickable <div className="post__option">',
            'Pusher channel never unbound on unmount',
          ]}
          modern={[
            'new FormData(form) + fetch without Content-Type (browser sets the boundary)',
            'TypeScript strict catches undefined identifiers at compile time',
            'key={post._id} from the database',
            'usePusherDelta: PostSchema.safeParse → prependUnique by _id',
            '<button aria-pressed aria-label> actions, zero console noise',
            'cleanup: channel.unbind_all(); pusher.unsubscribe(); pusher.disconnect()',
          ]}
        />
      </section>
    </>
  );
}
