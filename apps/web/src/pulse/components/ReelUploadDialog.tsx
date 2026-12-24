import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Dialog } from '../../components/Dialog';
import { listDossiers } from '../api';
import { useResource } from '../hooks/useResource';
import { useSignedIn } from '../hooks/useSignedIn';
import { checkReelFile, publishReel, readTelemetryFile } from '../publishReel';
import { CAPTIONS_TEMPLATE, ReelDraftSchema, type Reel } from '../schemas';

export function ReelUploadDialog({ onClose, onPublished }: { onClose: () => void; onPublished: (reel: Reel) => void }) {
  const id = useId();
  const withToken = useSignedIn();
  const { resource: dossiers } = useResource('dossiers:options', (signal) => listDossiers({}, signal));
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const upload = useRef<AbortController | null>(null);
  const busy = progress !== null;

  // Closing the dialog or leaving the page stops a running upload.
  useEffect(() => () => upload.current?.abort(), []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const video = data.get('video');
    const telemetryFile = data.get('telemetry');
    setError(null);
    const ctrl = new AbortController();
    try {
      if (!(video instanceof File)) throw new Error('Choose an MP4 video.');
      const problem = await checkReelFile(video);
      if (problem) throw new Error(problem);
      const telemetry = telemetryFile instanceof File && telemetryFile.size > 0 ? await readTelemetryFile(telemetryFile) : undefined;
      const draft = ReelDraftSchema.safeParse({
        title: data.get('title'),
        captionsVtt: data.get('captions'),
        ...(data.get('dossierId') ? { dossierId: data.get('dossierId') } : {}),
        ...(telemetry ? { telemetry } : {}),
      });
      if (!draft.success) throw new Error(`${draft.error.issues[0]?.message ?? 'Check the form'}.`);
      upload.current = ctrl;
      const reel = await withToken((token) => {
        setProgress(0);
        return publishReel(token, video, draft.data, { signal: ctrl.signal, onProgress: setProgress });
      });
      onPublished(reel);
      onClose();
    } catch (err) {
      setProgress(null);
      setError(ctrl.signal.aborted ? 'Upload cancelled.' : err instanceof Error ? err.message : 'Publishing failed. Try again.');
    }
  }

  return (
    <Dialog open title="Upload a reel" onClose={onClose} className="dossier-dialog">
      <form onSubmit={(e) => void handleSubmit(e)} noValidate aria-busy={busy}>
        <div className="field">
          <label htmlFor={`${id}-video`}>Video (MP4, up to 50 MB)</label>
          <input id={`${id}-video`} name="video" type="file" accept="video/mp4" disabled={busy} />
        </div>
        <div className="field">
          <label htmlFor={`${id}-title`}>Title</label>
          <input id={`${id}-title`} name="title" maxLength={120} readOnly={busy} />
        </div>
        <div className="field">
          <label htmlFor={`${id}-dossier`}>Dossier (optional)</label>
          <select id={`${id}-dossier`} name="dossierId" disabled={busy}>
            <option value="">Not part of a dossier</option>
            {dossiers.data?.items.map((d) => (
              <option key={d._id} value={d._id}>
                {d.title}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor={`${id}-captions`}>Captions in WebVTT format</label>
          <textarea id={`${id}-captions`} name="captions" rows={5} defaultValue={CAPTIONS_TEMPLATE} readOnly={busy} aria-describedby={`${id}-captions-help`} />
          <p id={`${id}-captions-help`} className="field-help">
            Write down speech and important sounds. Keep the example if nobody speaks.
          </p>
        </div>
        <div className="field">
          <label htmlFor={`${id}-telemetry`}>Recoil telemetry, JSON (optional)</label>
          <input id={`${id}-telemetry`} name="telemetry" type="file" accept="application/json,.json" disabled={busy} />
        </div>
        {busy ? (
          <div className="field">
            <label htmlFor={`${id}-progress`}>Uploading, {progress}%</label>
            <progress id={`${id}-progress`} className="petition-bar" max={100} value={progress} />
          </div>
        ) : null}
        {error ? (
          <p role="alert" className="field-error">
            {error}
          </p>
        ) : null}
        <div className="pulse-actions">
          {busy ? (
            <button type="button" className="btn btn--ghost" onClick={() => upload.current?.abort()}>
              Cancel upload
            </button>
          ) : null}
          <button type="submit" className="btn" disabled={busy}>
            Publish reel
          </button>
        </div>
      </form>
    </Dialog>
  );
}
