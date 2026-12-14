import type { OptimisticPost } from './feedReducer';

interface FailedUploadsBannerProps {
  failed: readonly OptimisticPost[];
  onRetry: (entry: OptimisticPost) => void;
  onDismiss: (entry: OptimisticPost) => void;
}

/** Rollback notice for optimistic posts that the server rejected; each one can be retried. */
export function FailedUploadsBanner({ failed, onRetry, onDismiss }: FailedUploadsBannerProps) {
  if (failed.length === 0) return null;
  return (
    <div role="alert" className="card upload-banner">
      <p className="upload-banner-title">
        {failed.length === 1 ? 'A post could not be published.' : `${failed.length} posts could not be published.`}
      </p>
      <ul className="plain-list upload-banner-list">
        {failed.map((entry) => (
          <li key={entry.tempId}>
            <p>
              <strong>“{entry.draft.caption}”</strong> — {entry.error}
            </p>
            <div className="upload-banner-actions">
              <button
                type="button"
                className="btn btn--small"
                aria-label={`Retry “${entry.draft.caption}”`}
                onClick={() => onRetry(entry)}
              >
                Retry
              </button>
              <button
                type="button"
                className="btn btn--ghost btn--small"
                aria-label={`Discard “${entry.draft.caption}”`}
                onClick={() => onDismiss(entry)}
              >
                Discard
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
