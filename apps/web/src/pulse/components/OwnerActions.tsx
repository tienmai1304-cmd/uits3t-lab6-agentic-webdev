import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Dialog } from '../../components/Dialog';
import { deleteDossier, updateDossier } from '../api';
import { useSignedIn } from '../hooks/useSignedIn';
import type { Dossier, DossierDraft } from '../schemas';
import { usePulseDispatch } from '../state/contexts';
import { DossierFormDialog } from './DossierFormDialog';

/** Edit, send to review and delete. Shown to the author; the API enforces the same rule. */
export function OwnerActions({ dossier, onChange }: { dossier: Dossier; onChange: (next: Dossier) => void }) {
  const [open, setOpen] = useState<'edit' | 'delete' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const withToken = useSignedIn();
  const dispatch = usePulseDispatch();
  const navigate = useNavigate();
  const notify = (message: string) => dispatch({ type: 'notice/set', message });

  async function edit(draft: DossierDraft) {
    onChange(await withToken((token) => updateDossier(token, dossier._id, draft)));
    notify('Dossier saved.');
  }

  async function run(action: () => Promise<void>) {
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That did not work. Try again.');
    }
  }

  const sendToReview = () =>
    run(async () => {
      onChange(await withToken((token) => updateDossier(token, dossier._id, { status: 'under-review' })));
      notify('Sent to review.');
    });

  const remove = () =>
    run(async () => {
      await withToken((token) => deleteDossier(token, dossier._id));
      notify('Dossier deleted.');
      await navigate('/pulse/dossiers');
    });

  return (
    <div className="pulse-actions">
      <button type="button" className="btn btn--ghost" onClick={() => setOpen('edit')}>
        Edit dossier
      </button>
      {dossier.status === 'collecting' ? (
        <button type="button" className="btn btn--ghost" onClick={() => void sendToReview()}>
          Send to review
        </button>
      ) : null}
      <button type="button" className="btn btn--ghost" onClick={() => setOpen('delete')}>
        Delete dossier
      </button>
      {error && open !== 'delete' ? (
        <p role="alert" className="field-error">
          {error}
        </p>
      ) : null}
      {open === 'edit' ? (
        <DossierFormDialog title="Edit dossier" submitLabel="Save changes" initial={dossier} onSubmit={edit} onClose={() => setOpen(null)} />
      ) : null}
      <Dialog open={open === 'delete'} title="Delete this dossier?" onClose={() => setOpen(null)}>
        <p>“{dossier.title}” and its signatures will be removed. This cannot be undone.</p>
        {error ? (
          <p role="alert" className="field-error">
            {error}
          </p>
        ) : null}
        <div className="pulse-actions">
          <button type="button" className="btn btn--ghost" onClick={() => setOpen(null)}>
            Keep dossier
          </button>
          <button type="button" className="btn" onClick={() => void remove()}>
            Delete dossier
          </button>
        </div>
      </Dialog>
    </div>
  );
}
