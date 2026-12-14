import { movementArrow, movementText, ordinal, plural } from './format';
import type { RelegationDelta } from './relegation';

/** One-line answer to "how bad is it?" next to the counter. */
export function RelegationSummary({ delta, sinceMatchday }: { delta: RelegationDelta | null; sinceMatchday: number }) {
  if (!delta) return <p className="muted">Club not found in this table.</p>;
  return (
    <dl className="relegation-summary">
      <div>
        <dt>Position</dt>
        <dd>
          {ordinal(delta.position)} of {delta.of}
        </dd>
      </div>
      <div>
        <dt>{delta.inDropZone ? 'Behind safety' : 'Clear of the drop'}</dt>
        <dd>{plural(delta.gap, 'point')}</dd>
      </div>
      <div>
        <dt>Since matchday {sinceMatchday}</dt>
        <dd>
          <span aria-hidden="true">{movementArrow(delta.delta)} </span>
          {movementText(delta.delta)}
        </dd>
      </div>
    </dl>
  );
}
