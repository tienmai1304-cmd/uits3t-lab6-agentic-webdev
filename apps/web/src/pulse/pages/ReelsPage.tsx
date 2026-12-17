import { useState } from 'react';
import { listReels } from '../api';
import { ReelPlayer } from '../components/ReelPlayer';
import { ReelUploadDialog } from '../components/ReelUploadDialog';
import { ResourceError } from '../components/ResourceError';
import { usePageTitle } from '../hooks/usePageTitle';
import { useResource } from '../hooks/useResource';
import type { Reel } from '../schemas';
import { usePulseDispatch } from '../state/contexts';

export default function ReelsPage() {
  usePageTitle('Handcam reels');
  const dispatch = usePulseDispatch();
  const [uploading, setUploading] = useState(false);
  const { resource, reload, replace } = useResource('reels:all', (signal) => listReels({}, signal));

  function published(reel: Reel) {
    if (resource.status === 'ready') replace([reel, ...resource.data]);
    else reload();
    dispatch({ type: 'notice/set', message: 'Reel published.' });
  }

  return (
    <section aria-labelledby="reels-title">
      <div className="pulse-titlebar">
        <h1 id="reels-title">Handcam reels</h1>
        <button type="button" className="btn" onClick={() => setUploading(true)}>
          Upload a reel
        </button>
      </div>
      {resource.status === 'loading' ? <p aria-busy="true">Loading reels…</p> : null}
      {resource.status === 'error' ? <ResourceError what="The reels" message={resource.error} onRetry={reload} /> : null}
      {resource.status === 'ready' && resource.data.length === 0 ? <p>No reels yet. Upload the first one.</p> : null}
      {resource.status === 'ready' ? (
        <ul className="reel-list">
          {resource.data.map((reel) => (
            <li key={reel._id}>
              <ReelPlayer reel={reel} />
            </li>
          ))}
        </ul>
      ) : null}
      {uploading ? <ReelUploadDialog onClose={() => setUploading(false)} onPublished={published} /> : null}
    </section>
  );
}
