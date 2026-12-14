import { useEffect, useRef, useState } from 'react';
import type { RecordedApproval } from './recordedRun';
import { DiffView } from './DiffView';

type Decision = 'approved' | 'denied';

/**
 * You play the developer: each recorded propose_a11y_patch request waits for
 * Approve or Deny. Nothing is "written" unless you approve: the same contract
 * as toolApproval: { propose_a11y_patch: 'user-approval' }.
 */
export function ApprovalDemo({ approvals }: { approvals: readonly RecordedApproval[] }) {
  const [decisions, setDecisions] = useState<Readonly<Record<string, Decision>>>({});
  const [status, setStatus] = useState('');
  const resetRef = useRef<HTMLButtonElement>(null);
  const pendingIndex = approvals.findIndex((a) => !decisions[a.approvalId]);
  const pending = approvals[pendingIndex];
  const done = pendingIndex === -1;
  const written = approvals.filter((a) => decisions[a.approvalId] === 'approved').length;

  useEffect(() => {
    if (done) resetRef.current?.focus();
  }, [done]);

  function decide(a: RecordedApproval, d: Decision) {
    setDecisions((prev) => ({ ...prev, [a.approvalId]: d }));
    setStatus(
      d === 'approved'
        ? `Approved: applyUnifiedDiff writes ${a.file} (${a.rule}).`
        : `Denied: execution-denied is returned to the agent; ${a.file} is not written and the patch is not retried.`,
    );
  }

  function reset() {
    setDecisions({});
    setStatus('Demo reset. Three patches are waiting for your decision.');
  }

  return (
    <div className="hw2-approval">
      <div className="card card--dark agent-bar">
        <p className="mono">
          toolApproval: propose_a11y_patch → user-approval · decided {Object.keys(decisions).length}/{approvals.length}
        </p>
      </div>
      {pending ? (
        <section className="card approval" aria-labelledby="hw2-pending-title">
          <h3 id="hw2-pending-title">
            Patch {pendingIndex + 1} of {approvals.length}: <code>{pending.rule}</code> in <code>{pending.file}</code>
          </h3>
          <p>The agent called propose_a11y_patch. The MCP server returned this diff; nothing has been written yet.</p>
          <DiffView diff={pending.diff} label={`Proposed diff ${pendingIndex + 1} of ${approvals.length}`} />
          <div className="mcp-actions">
            <button type="button" className="btn btn--small" onClick={() => decide(pending, 'approved')}>
              Approve patch
            </button>
            <button type="button" className="btn btn--ghost btn--small" onClick={() => decide(pending, 'denied')}>
              Deny patch
            </button>
          </div>
          <p className="muted">
            In the recorded run the developer {pending.approved ? 'approved' : 'denied'} this one: “{pending.reason}”.
          </p>
        </section>
      ) : (
        <section className="card approval" aria-labelledby="hw2-done-title">
          <h3 id="hw2-done-title">All requests decided</h3>
          <p>
            {written} patch{written === 1 ? '' : 'es'} written, {approvals.length - written} denied and left untouched.
          </p>
          <button ref={resetRef} type="button" className="btn btn--small" onClick={reset}>
            Reset approval demo
          </button>
        </section>
      )}
      <ul className="plain-list hw2-decisions" aria-label="Your decisions">
        {approvals
          .filter((a) => decisions[a.approvalId])
          .map((a) => (
            <li key={a.approvalId}>
              <span className={`badge ${decisions[a.approvalId] === 'approved' ? 'badge--ok' : 'badge--bad'}`}>
                {decisions[a.approvalId] === 'approved' ? 'written' : 'not written'}
              </span>{' '}
              <code>{a.rule}</code> in <code>{a.file}</code>
            </li>
          ))}
      </ul>
      <p role="status" className="mono">
        {status}
      </p>
    </div>
  );
}
