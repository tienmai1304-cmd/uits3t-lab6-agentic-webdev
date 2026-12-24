/** Same wording and recovery for every failed load. */
export function ResourceError({ what, message, onRetry }: { what: string; message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="card pulse-error">
      <p>
        <strong>{what} could not be loaded.</strong> {message}
      </p>
      <button type="button" className="btn" onClick={onRetry}>
        Try again
      </button>
    </div>
  );
}
