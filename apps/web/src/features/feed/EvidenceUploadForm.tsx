import { useId, useRef, useState, type FormEvent } from 'react';

interface EvidenceUploadFormProps {
  /** Receives the native FormData (caption + media file). */
  onSubmit: (data: FormData) => Promise<void>;
}

const ACCEPT = 'image/jpeg,image/png,image/webp';
const MAX_BYTES = 5 * 1024 * 1024;

export function EvidenceUploadForm({ onSubmit }: EvidenceUploadFormProps) {
  const id = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const data = new FormData(e.currentTarget);
    const file = data.get('media');
    const caption = String(data.get('caption') ?? '').trim();
    if (!caption) return setError('Caption is required');
    if (!(file instanceof File) || file.size === 0) return setError('Choose an image file');
    if (!ACCEPT.split(',').includes(file.type)) return setError('Only JPEG, PNG or WebP images are allowed');
    if (file.size > MAX_BYTES) return setError('File exceeds the 5MB limit');
    setBusy(true);
    try {
      await onSubmit(data);
      formRef.current?.reset();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form ref={formRef} className="card upload-form" onSubmit={handleSubmit} noValidate aria-busy={busy}>
      <h3>Submit evidence</h3>
      <div className="field">
        <label htmlFor={`${id}-caption`}>Caption</label>
        <textarea id={`${id}-caption`} name="caption" rows={2} maxLength={280} />
      </div>
      <div className="field">
        <label htmlFor={`${id}-media`}>Image (JPEG/PNG/WebP, max 5MB)</label>
        <input id={`${id}-media`} name="media" type="file" accept={ACCEPT} />
      </div>
      {error ? (
        <p role="alert" className="field-error">
          {error}
        </p>
      ) : null}
      <button className="btn" type="submit" disabled={busy}>
        {busy ? 'Posting…' : 'Post evidence'}
      </button>
    </form>
  );
}
