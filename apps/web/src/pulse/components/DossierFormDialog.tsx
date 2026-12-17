import { useId, useState, type FormEvent } from 'react';
import { Dialog } from '../../components/Dialog';
import { DossierDraftSchema, EVIDENCE_KIND, KIND_LABEL, type Dossier, type DossierDraft, type EvidenceKind } from '../schemas';

interface EvidenceRow {
  id: string;
  kind: EvidenceKind;
  label: string;
  note: string;
  sourceUrl: string;
}

interface Props {
  title: string;
  submitLabel: string;
  initial?: Dossier;
  onSubmit: (draft: DossierDraft) => Promise<void>;
  onClose: () => void;
}

const emptyRow = (): EvidenceRow => ({ id: crypto.randomUUID(), kind: 'handcam', label: '', note: '', sourceUrl: '' });

/** Create and edit share this form. Rows keep the evidence id as their React key and as the stored id. */
export function DossierFormDialog({ title, submitLabel, initial, onSubmit, onClose }: Props) {
  const id = useId();
  const [rows, setRows] = useState<EvidenceRow[]>(() => (initial?.evidence ?? []).map((e) => ({ ...e, sourceUrl: e.sourceUrl ?? '' })));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const patchRow = (rowId: string, patch: Partial<EvidenceRow>) =>
    setRows((list) => list.map((r) => (r.id === rowId ? { ...r, ...patch } : r)));

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const goal = String(data.get('petitionGoal') ?? '').trim();
    const parsed = DossierDraftSchema.safeParse({
      title: data.get('title'),
      summary: data.get('summary'),
      tags: String(data.get('tags') ?? '')
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      petitionGoal: goal === '' ? Number.NaN : Number(goal),
      evidence: rows.map(({ sourceUrl, ...row }) => ({ ...row, ...(sourceUrl.trim() ? { sourceUrl: sourceUrl.trim() } : {}) })),
    });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        // evidence.2.label → keyed by row id, so removing a row cannot shift messages.
        const [field, index, key] = issue.path;
        const row = field === 'evidence' && typeof index === 'number' ? rows[index] : undefined;
        next[row ? `${row.id}.${String(key)}` : String(field)] ??= issue.message;
      }
      setErrors(next);
      setFormError('Some fields need another look.');
      return;
    }
    setErrors({});
    setFormError(null);
    setPending(true);
    try {
      await onSubmit(parsed.data);
      onClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Saving failed. Try again.');
      setPending(false);
    }
  }

  /** Attributes that tie a control to its error text. */
  const invalid = (key: string) => (errors[key] ? { 'aria-invalid': true, 'aria-describedby': `${id}-${key}-error` } : {});
  const errorText = (key: string) =>
    errors[key] ? (
      <p id={`${id}-${key}-error`} className="field-error">
        {errors[key]}
      </p>
    ) : null;

  return (
    <Dialog open title={title} onClose={onClose} className="dossier-dialog">
      <form onSubmit={(e) => void handleSubmit(e)} noValidate aria-busy={pending}>
        <div className="field">
          <label htmlFor={`${id}-title`}>Title</label>
          <input id={`${id}-title`} name="title" maxLength={120} defaultValue={initial?.title} {...invalid('title')} />
          {errorText('title')}
        </div>
        <div className="field">
          <label htmlFor={`${id}-summary`}>Summary</label>
          <textarea id={`${id}-summary`} name="summary" rows={3} maxLength={600} defaultValue={initial?.summary} {...invalid('summary')} />
          {errorText('summary')}
        </div>
        <div className="field">
          <label htmlFor={`${id}-tags`}>Tags, separated by commas</label>
          <input id={`${id}-tags`} name="tags" defaultValue={initial?.tags.join(', ')} {...invalid('tags')} />
          {errorText('tags')}
        </div>
        <div className="field">
          <label htmlFor={`${id}-goal`}>Signature goal</label>
          <input id={`${id}-goal`} name="petitionGoal" type="number" min={10} defaultValue={initial?.petitionGoal ?? 1000} {...invalid('petitionGoal')} />
          {errorText('petitionGoal')}
        </div>

        {rows.map((row, i) => (
          <fieldset key={row.id} className="evidence-row">
            <legend>Evidence item {i + 1}</legend>
            <div className="field">
              <label htmlFor={`${row.id}-kind`}>Type</label>
              <select id={`${row.id}-kind`} value={row.kind} onChange={(e) => patchRow(row.id, { kind: e.target.value as EvidenceKind })}>
                {EVIDENCE_KIND.map((k) => (
                  <option key={k} value={k}>
                    {KIND_LABEL[k]}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor={`${row.id}-label`}>Name</label>
              <input id={`${row.id}-label`} value={row.label} maxLength={120} onChange={(e) => patchRow(row.id, { label: e.target.value })} {...invalid(`${row.id}.label`)} />
              {errorText(`${row.id}.label`)}
            </div>
            <div className="field">
              <label htmlFor={`${row.id}-note`}>What it shows</label>
              <textarea id={`${row.id}-note`} rows={2} value={row.note} maxLength={500} onChange={(e) => patchRow(row.id, { note: e.target.value })} {...invalid(`${row.id}.note`)} />
              {errorText(`${row.id}.note`)}
            </div>
            <div className="field">
              <label htmlFor={`${row.id}-url`}>Source link (optional)</label>
              <input id={`${row.id}-url`} type="url" value={row.sourceUrl} onChange={(e) => patchRow(row.id, { sourceUrl: e.target.value })} {...invalid(`${row.id}.sourceUrl`)} />
              {errorText(`${row.id}.sourceUrl`)}
            </div>
            <button type="button" className="btn btn--ghost" onClick={() => setRows((list) => list.filter((r) => r.id !== row.id))}>
              Remove item {i + 1}
            </button>
          </fieldset>
        ))}

        {formError ? (
          <p role="alert" className="field-error">
            {formError}
          </p>
        ) : null}
        <div className="pulse-actions">
          <button type="button" className="btn btn--ghost" disabled={rows.length >= 20} onClick={() => setRows((list) => [...list, emptyRow()])}>
            Add evidence item
          </button>
          <button type="submit" className="btn" disabled={pending}>
            {submitLabel}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
