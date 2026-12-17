import { Link } from 'react-router';
import { listDossiers } from '../api';
import { DossierCard } from '../components/DossierCard';
import { ResourceError } from '../components/ResourceError';
import { describeStreak } from '../streakSummary';
import { useLeague } from '../state/contexts';
import { usePageTitle } from '../hooks/usePageTitle';
import { useResource } from '../hooks/useResource';

function LatestDossiers() {
  const { resource, reload } = useResource('dossiers:latest', (signal) => listDossiers({ limit: 3 }, signal));
  return (
    <section aria-labelledby="latest-title">
      <h2 id="latest-title">Latest dossiers</h2>
      {resource.status === 'loading' ? <p className="latest-loading" aria-busy="true">Loading dossiers…</p> : null}
      {resource.status === 'error' ? <ResourceError what="The dossiers" message={resource.error} onRetry={reload} /> : null}
      {resource.status === 'ready' ? (
        <ul className="dossier-list">
          {resource.data.items.map((d) => (
            <li key={d._id}>
              <DossierCard dossier={d} headingLevel={3} />
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

function StreakNow() {
  const { state } = useLeague();
  return (
    <section className="pulse-streak" aria-labelledby="streak-title">
      <h2 id="streak-title">Man Dan FC right now</h2>
      <p>{describeStreak(state)}</p>
      <Link className="btn btn--ghost" to="/pulse/tracker">
        Open the tracker
      </Link>
    </section>
  );
}

export function PulseHome() {
  usePageTitle('Home');
  return (
    <>
      <section className="pulse-hero" aria-labelledby="pulse-title">
        <h1 id="pulse-title">
          Check the evidence <span className="tag">before you share it</span>
        </h1>
        <p>
          Dossiers pair handcam recordings with recoil telemetry so anyone can repeat the comparison. Read one, then decide whether to
          sign its petition.
        </p>
        <div className="pulse-actions">
          <Link className="btn" to="/pulse/dossiers">
            Browse dossiers
          </Link>
          <Link className="btn btn--ghost" to="/pulse/reels">
            Watch handcam reels
          </Link>
        </div>
      </section>
      <LatestDossiers />
      <StreakNow />
    </>
  );
}
