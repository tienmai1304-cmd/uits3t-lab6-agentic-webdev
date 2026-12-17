import { Link, useParams } from 'react-router';
import { getDossier } from '../api';
import { DossierReels } from '../components/DossierReels';
import { DrawerToggle, EvidenceDrawer } from '../components/EvidenceDrawer';
import { OwnerActions } from '../components/OwnerActions';
import { PetitionPanel } from '../components/PetitionPanel';
import { ResourceError } from '../components/ResourceError';
import { formatDate } from '../format';
import { usePageTitle } from '../hooks/usePageTitle';
import { useResource } from '../hooks/useResource';
import { DossierId, STATUS_LABEL, type Dossier } from '../schemas';
import { useSession } from '../state/contexts';
import { PulseNotFound } from './PulseNotFound';

function DossierView({ dossier, onChange }: { dossier: Dossier; onChange: (next: Dossier) => void }) {
  usePageTitle(dossier.title);
  const { user } = useSession();
  return (
    <article className="dossier-container" aria-labelledby="dossier-title">
      <div className="dossier-layout">
        <div className="dossier-body">
          <p className="dossier-meta">
            <span className={`badge${dossier.status === 'verified' ? ' badge--ok' : ''}`}>{STATUS_LABEL[dossier.status]}</span> Updated{' '}
            <time dateTime={dossier.updatedAt}>{formatDate(dossier.updatedAt)}</time>
          </p>
          <h1 id="dossier-title">{dossier.title}</h1>
          <p className="dossier-summary">{dossier.summary}</p>
          {dossier.tags.length > 0 ? (
            <ul className="tag-list" aria-label="Tags">
              {dossier.tags.map((tag) => (
                <li key={tag}>#{tag}</li>
              ))}
            </ul>
          ) : null}
          <DrawerToggle count={dossier.evidence.length} />
          <PetitionPanel dossier={dossier} />
          <DossierReels dossierId={dossier._id} />
          {user?.uid === dossier.authorUid ? <OwnerActions dossier={dossier} onChange={onChange} /> : null}
        </div>
        <EvidenceDrawer items={dossier.evidence} />
      </div>
    </article>
  );
}

function LoadedDossier({ id }: { id: string }) {
  const { resource, reload, replace } = useResource(`dossier:${id}`, (signal) => getDossier(id, signal));
  if (resource.status === 'loading') return <p aria-busy="true">Loading dossier…</p>;
  if (resource.status === 'error') return <ResourceError what="This dossier" message={resource.error} onRetry={reload} />;
  return <DossierView dossier={resource.data} onChange={replace} />;
}

export function DossierPage() {
  const id = DossierId.safeParse(useParams().id);
  if (!id.success) return <PulseNotFound />;
  return (
    <>
      <p>
        <Link className="back-link" to="/pulse/dossiers">
          All dossiers
        </Link>
      </p>
      <LoadedDossier key={id.data} id={id.data} />
    </>
  );
}
