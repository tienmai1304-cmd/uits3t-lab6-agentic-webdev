import { listReels } from '../api';
import { useResource } from '../hooks/useResource';
import { ReelPlayer } from './ReelPlayer';
import { ResourceError } from './ResourceError';

/** Reels filed under one dossier. Renders nothing when there are none. */
export function DossierReels({ dossierId }: { dossierId: string }) {
  const { resource, reload } = useResource(`reels:${dossierId}`, (signal) => listReels({ dossierId }, signal));
  if (resource.status === 'error') return <ResourceError what="The reels" message={resource.error} onRetry={reload} />;
  if (resource.status !== 'ready' || resource.data.length === 0) return null;
  return (
    <section aria-labelledby="dossier-reels-title">
      <h2 id="dossier-reels-title">Recordings</h2>
      <ul className="reel-list">
        {resource.data.map((reel) => (
          <li key={reel._id}>
            <ReelPlayer reel={reel} headingLevel={3} />
          </li>
        ))}
      </ul>
    </section>
  );
}
