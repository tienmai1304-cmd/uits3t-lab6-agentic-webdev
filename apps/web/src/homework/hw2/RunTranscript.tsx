import { CodeBlock } from '../../components/CodeBlock';
import { entryKey, summarizeOutput, type RecordedApproval, type TranscriptEntry } from './recordedRun';
import { DiffView } from './DiffView';

interface Props {
  entries: readonly TranscriptEntry[];
  approvals: readonly RecordedApproval[];
}

/** Read-only replay of the recorded agent run, one list item per message part. */
export function RunTranscript({ entries, approvals }: Props) {
  const toolByCall = new Map(entries.flatMap((e) => (e.kind === 'tool-call' ? [[e.callId, e.tool] as const] : [])));
  const approvalById = new Map(approvals.map((a) => [a.approvalId, a]));
  return (
    <ol className="trace hw2-trace" aria-label="Recorded agent run">
      {entries.map((e) => (
        <li key={entryKey(e)} className={`trace-item hw2-${e.kind}`}>
          {e.kind === 'user' ? (
            <p>
              <span className="badge">user</span> {e.text}
            </p>
          ) : null}
          {e.kind === 'tool-call' ? (
            <p className="mono trace-call">
              → tool-call <strong>{e.tool}</strong> {JSON.stringify(e.input)}
            </p>
          ) : null}
          {e.kind === 'tool-result' ? (
            <div className="trace-result">
              <p className="mono">
                ← {e.tool}{' '}
                <span className={`badge ${e.isError ? 'badge--bad' : 'badge--ok'}`}>{e.isError ? 'needs attention' : 'ok'}</span>
              </p>
              <p className="mono">{summarizeOutput(e.output)}</p>
              <details>
                <summary>Raw output of {e.tool}</summary>
                <CodeBlock label={`Raw output of ${e.tool}`}>{JSON.stringify(e.output, null, 2)}</CodeBlock>
              </details>
            </div>
          ) : null}
          {e.kind === 'approval-request' ? (
            <div className="card approval">
              <p className="mono">
                <span className="tag">tool-approval-request</span> {toolByCall.get(e.callId) ?? 'tool'} paused for a human
              </p>
              {approvalById.get(e.approvalId) ? (
                <DiffView
                  diff={approvalById.get(e.approvalId)?.diff ?? ''}
                  label={`Diff shown to the developer for ${approvalById.get(e.approvalId)?.rule ?? 'patch'}`}
                />
              ) : null}
            </div>
          ) : null}
          {e.kind === 'approval-response' ? (
            <p className="mono">
              <span className={`badge ${e.approved ? 'badge--ok' : 'badge--bad'}`}>{e.approved ? 'approved' : 'denied'}</span>{' '}
              {e.reason ?? ''}
            </p>
          ) : null}
          {e.kind === 'assistant' ? <p className="trace-report">{e.text}</p> : null}
        </li>
      ))}
    </ol>
  );
}
