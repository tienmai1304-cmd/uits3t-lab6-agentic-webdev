import { useId, useRef, useState, type FormEvent } from 'react';
import { toFieldErrors } from '../auth/schemas';
import { ComposerSchema, type ComposerDraft } from './composerSchema';

type Field = keyof ComposerDraft;

interface PostComposerProps {
  /** Runs the upload; report progress 0–100 through onProgress. Rejects on failure. */
  onPublish: (draft: ComposerDraft, onProgress: (percent: number) => void) => Promise<void>;
}

/** Caption + image composer: native FormData, Zod-validated, labelled inputs, live progress bar. */
export function PostComposer({ onPublish }: PostComposerProps) {
  const id = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const busy = progress !== null;

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);
    const form = e.currentTarget;
    const data = new FormData(form);
    // Read the File from the input's FileList (same object FormData would carry).
    const media = form.elements.namedItem('media');
    const file = media instanceof HTMLInputElement ? media.files?.[0] : undefined;
    const parsed = ComposerSchema.safeParse({ caption: data.get('caption') ?? '', file });
    if (!parsed.success) {
      setErrors(toFieldErrors(parsed.error));
      return;
    }
    setErrors({});
    setProgress(0);
    try {
      await onPublish(parsed.data, setProgress);
      formRef.current?.reset();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setProgress(null);
    }
  }

  const field = (name: Field) => ({
    id: `${id}-${name}`,
    name: name === 'file' ? 'media' : name,
    'aria-invalid': errors[name] ? true : undefined,
    'aria-describedby': errors[name] ? `${id}-${name}-error` : undefined,
  });

  return (
    <form ref={formRef} className="card composer" onSubmit={handleSubmit} noValidate aria-busy={busy} aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`}>New evidence post</h3>
      <div className="field">
        <label htmlFor={`${id}-caption`}>Caption</label>
        <textarea {...field('caption')} rows={2} maxLength={280} />
        {errors.caption ? (
          <p id={`${id}-caption-error`} className="field-error">
            {errors.caption}
          </p>
        ) : null}
      </div>
      <div className="field">
        <label htmlFor={`${id}-file`}>Image (JPEG, PNG or WebP, max 5MB)</label>
        <input {...field('file')} type="file" accept="image/jpeg,image/png,image/webp" />
        {errors.file ? (
          <p id={`${id}-file-error`} className="field-error">
            {errors.file}
          </p>
        ) : null}
      </div>
      {busy ? (
        <progress className="upload-bar" max={100} value={progress ?? 0} aria-label="Upload progress">
          {progress}%
        </progress>
      ) : null}
      {formError ? (
        <p role="alert" className="field-error">
          {formError}
        </p>
      ) : null}
      <button className="btn" type="submit" disabled={busy}>
        {busy ? `Uploading ${progress}%` : 'Post evidence'}
      </button>
    </form>
  );
}
