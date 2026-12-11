import { useId, useRef, useState, type FormEvent } from 'react';
import type { Post } from '../../types/post';
import { createPost, requestSignature, validateFile } from './mediaApi';
import { uploadWithProgress } from './uploadWithProgress';

type Phase = 'idle' | 'signing' | 'uploading' | 'saving' | 'done' | 'error';

interface MediaUploadProps {
  getToken: () => Promise<string | null>;
  username: string;
  onPosted?: (post: Post) => void;
}

const PHASE_LABEL: Record<Phase, string> = {
  idle: 'Ready',
  signing: '1/3 Requesting signed URL…',
  uploading: '2/3 Uploading directly to storage…',
  saving: '3/3 Saving CDN pointer to MongoDB…',
  done: 'Done — post saved',
  error: 'Failed',
};

/** Sign → PUT to bucket → persist metadata. The API never buffers the file. */
export function MediaUpload({ getToken, username, onPosted }: MediaUploadProps) {
  const id = useId();
  const [phase, setPhase] = useState<Phase>('idle');
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Post | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const busy = phase === 'signing' || phase === 'uploading' || phase === 'saving';

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const file = data.get('file');
    const caption = String(data.get('caption') ?? '').trim();
    setError(null);
    setResult(null);
    if (!(file instanceof File) || file.size === 0) return setError('Choose an image first');
    const invalid = validateFile(file);
    if (invalid) return setError(invalid);
    if (!caption) return setError('Caption is required');

    const token = await getToken();
    if (!token) return setError('Sign in first (Exercise 0.1) — the sign endpoint requires a Bearer token');

    abortRef.current = new AbortController();
    try {
      setPhase('signing');
      const signed = await requestSignature(token, file);
      setPhase('uploading');
      setProgress(0);
      await uploadWithProgress(signed.uploadUrl, file, signed.headers, setProgress, abortRef.current.signal);
      setPhase('saving');
      const post = await createPost(token, { caption, mediaUrl: signed.publicUrl, username });
      setResult(post);
      setPhase('done');
      onPosted?.(post);
    } catch (err) {
      setPhase('error');
      setError(err instanceof Error ? err.message : 'Upload failed');
    }
  }

  return (
    <form className="card media-upload" onSubmit={handleSubmit} noValidate aria-busy={busy}>
      <div className="field">
        <label htmlFor={`${id}-file`}>Upload verified evidence</label>
        <input id={`${id}-file`} name="file" type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} />
      </div>
      <div className="field">
        <label htmlFor={`${id}-caption`}>Caption</label>
        <input id={`${id}-caption`} name="caption" type="text" maxLength={280} disabled={busy} />
      </div>
      <p className="mono upload-phase" aria-live="polite">
        {PHASE_LABEL[phase]}
      </p>
      <progress className="upload-bar" max={100} value={progress} aria-label="Upload progress">
        {progress}%
      </progress>
      {error ? (
        <p role="alert" className="field-error">
          {error}
        </p>
      ) : null}
      {result ? (
        <p className="upload-result">
          Stored at <a href={result.mediaUrl}>{result.mediaUrl}</a>
        </p>
      ) : null}
      <div className="upload-actions">
        <button className="btn" type="submit" disabled={busy}>
          Upload
        </button>
        {busy ? (
          <button type="button" className="btn btn--ghost" onClick={() => abortRef.current?.abort()}>
            Cancel
          </button>
        ) : null}
      </div>
    </form>
  );
}
