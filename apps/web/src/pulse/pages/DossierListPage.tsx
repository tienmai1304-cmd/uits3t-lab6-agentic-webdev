import { useId, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { createDossier, listDossiers } from '../api';
import { DossierCard } from '../components/DossierCard';
import { DossierFormDialog } from '../components/DossierFormDialog';
import { ResourceError } from '../components/ResourceError';
import { useArrowNavigation } from '../hooks/useArrowNavigation';
import { usePageTitle } from '../hooks/usePageTitle';
import { useResource } from '../hooks/useResource';
import { useSignedIn } from '../hooks/useSignedIn';
import { DOSSIER_STATUS, STATUS_LABEL, type Dossier, type DossierDraft } from '../schemas';
import { usePulseDispatch } from '../state/contexts';

function DossierResults({ items, total, query }: { items: Dossier[]; total: number; query: string }) {
  const ref = useArrowNavigation<HTMLDivElement>('.dossier-link');
  const needle = query.trim().toLowerCase();
  const shown = needle
    ? items.filter((d) => [d.title, d.summary, ...d.tags].some((text) => text.toLowerCase().includes(needle)))
    : items;
  return (
    <div ref={ref}>
      <p role="status" className="dossier-results">
        {shown.length === 0
          ? 'No dossier matches. Clear the search or pick another status.'
          : `${shown.length} of ${total} ${total === 1 ? 'dossier' : 'dossiers'}`}
      </p>
      <ul className="dossier-list">
        {shown.map((d) => (
          <li key={d._id}>
            <DossierCard dossier={d} headingLevel={2} />
          </li>
        ))}
      </ul>
    </div>
  );
}

export function DossierListPage() {
  usePageTitle('Dossiers');
  const id = useId();
  const navigate = useNavigate();
  const dispatch = usePulseDispatch();
  const withToken = useSignedIn();
  const [params, setParams] = useSearchParams();
  const [creating, setCreating] = useState(false);
  const status = DOSSIER_STATUS.find((s) => s === params.get('status'));
  const query = params.get('q') ?? '';
  const { resource, reload } = useResource(`dossiers:${status ?? 'all'}`, (signal) => listDossiers({ status }, signal));

  /** Filters live in the URL, so a filtered list can be shared and survives a reload. */
  const setFilter = (name: 'status' | 'q', value: string) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set(name, value);
        else next.delete(name);
        return next;
      },
      { replace: true },
    );

  async function create(draft: DossierDraft) {
    const created = await withToken((token) => createDossier(token, draft));
    dispatch({ type: 'notice/set', message: 'Dossier created.' });
    await navigate(`/pulse/dossier/${created._id}`);
  }

  return (
    <section aria-labelledby="dossiers-title">
      <div className="pulse-titlebar">
        <h1 id="dossiers-title">Dossiers</h1>
        <button type="button" className="btn" onClick={() => setCreating(true)}>
          New dossier
        </button>
      </div>
      <search className="dossier-filters">
        <div className="field">
          <label htmlFor={`${id}-q`}>Search title, summary or tag</label>
          <input id={`${id}-q`} type="search" value={query} onChange={(e) => setFilter('q', e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor={`${id}-status`}>Status</label>
          <select id={`${id}-status`} value={status ?? ''} onChange={(e) => setFilter('status', e.target.value)}>
            <option value="">Any status</option>
            {DOSSIER_STATUS.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </div>
      </search>
      {resource.status === 'loading' ? <p aria-busy="true">Loading dossiers…</p> : null}
      {resource.status === 'error' ? <ResourceError what="The dossiers" message={resource.error} onRetry={reload} /> : null}
      {resource.status === 'ready' ? <DossierResults {...resource.data} query={query} /> : null}
      {creating ? (
        <DossierFormDialog title="New dossier" submitLabel="Create dossier" onSubmit={create} onClose={() => setCreating(false)} />
      ) : null}
    </section>
  );
}
