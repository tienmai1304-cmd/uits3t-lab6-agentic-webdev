import { Link } from 'react-router';
import { formatDate, formatNumber } from '../format';
import { STATUS_LABEL, type Dossier } from '../schemas';
import { usePulseState } from '../state/contexts';
import { selectPetition, visibleCount } from '../state/pulseReducer';

export function DossierCard({ dossier, headingLevel }: { dossier: Dossier; headingLevel: 2 | 3 }) {
  // The live counter may already be ahead of the list that was fetched earlier.
  const live = visibleCount(selectPetition(usePulseState(), dossier._id));
  const Heading = `h${headingLevel}` as const;
  return (
    <article className="card dossier-card">
      <p className="dossier-meta">
        <span className={`badge${dossier.status === 'verified' ? ' badge--ok' : ''}`}>{STATUS_LABEL[dossier.status]}</span>{' '}
        <time dateTime={dossier.createdAt}>{formatDate(dossier.createdAt)}</time>
      </p>
      <Heading>
        <Link className="dossier-link" to={`/pulse/dossier/${dossier._id}`}>
          {dossier.title}
        </Link>
      </Heading>
      <p>{dossier.summary}</p>
      <p className="dossier-count">
        {formatNumber(Math.max(live, dossier.petitionCount))} of {formatNumber(dossier.petitionGoal)} signatures
      </p>
    </article>
  );
}
