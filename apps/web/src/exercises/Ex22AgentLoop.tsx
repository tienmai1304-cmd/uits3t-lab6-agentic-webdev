import { CodeBlock } from '../components/CodeBlock';
import { useState } from 'react';
import { LegacyCompare } from '../components/LegacyCompare';

const MAX_STEPS = 15;
const BAD = '<div className="post__option" onClick={like}>Like</div>';
const FIX = '<button type="button" aria-pressed={liked} onClick={like}>Like</button>';

type Entry =
  | { kind: 'call'; tool: string; input: string }
  | { kind: 'result'; tool: string; text: string; isError: boolean }
  | { kind: 'approval'; tool: string; diff: string; decided?: 'approved' | 'denied' }
  | { kind: 'final'; text: string };

const SCRIPT: Entry[] = [
  { kind: 'call', tool: 'scanSecrets', input: '{ "dir": "apps/web/src" }' },
  { kind: 'result', tool: 'check_env_leaks', text: 'Clean: zero leaked credentials in 41 file(s).', isError: false },
  { kind: 'call', tool: 'auditWcag', input: '{ "dir": "apps/web/src/legacy" }' },
  { kind: 'result', tool: 'audit_wcag_buttons', text: 'WCAG VIOLATIONS: 1\n- clickable-non-button LegacyPost.tsx:7', isError: true },
  { kind: 'call', tool: 'applyPatch', input: '{ "path": "LegacyPost.tsx", "find": "<div…", "replace": "<button…" }' },
  { kind: 'approval', tool: 'applyPatch', diff: `--- a/LegacyPost.tsx\n+++ b/LegacyPost.tsx\n- ${BAD}\n+ ${FIX}` },
];

export default function Ex22AgentLoop() {
  const [trace, setTrace] = useState<Entry[]>([]);
  const [steps, setSteps] = useState(0);
  const pending = trace.find((e): e is Extract<Entry, { kind: 'approval' }> => e.kind === 'approval' && !e.decided);
  const done = trace.some((e) => e.kind === 'final');

  function run() {
    setTrace(SCRIPT);
    setSteps(3); // three model steps: scan → audit → propose patch (paused for approval)
  }

  function decide(decision: 'approved' | 'denied') {
    setTrace((t) => [
      ...t.map((e) => (e.kind === 'approval' && !e.decided ? { ...e, decided: decision } : e)),
      ...(decision === 'approved'
        ? ([
            { kind: 'result', tool: 'applyPatch', text: 'Patched LegacyPost.tsx', isError: false },
            { kind: 'final', text: 'Report: 0 secrets. 1 WCAG violation fixed (div → button with aria-pressed). Re-run Vitest + Playwright before merging.' },
          ] as Entry[])
        : ([
            { kind: 'result', tool: 'applyPatch', text: 'execution-denied: Rejected by developer', isError: true },
            { kind: 'final', text: 'Report: 1 WCAG violation left for a human (patch denied, not retried).' },
          ] as Entry[])),
    ]);
    setSteps((s) => s + 1);
  }

  return (
    <>
      <section aria-labelledby="ex22-sim">
        <div className="section-head">
          <h2 id="ex22-sim">
            <span className="tag">Agent loop</span>
          </h2>
          <p>A replay of packages/qa-agent: read-only tools run on their own, the mutating patch waits for you.</p>
        </div>
        <div className="agent-bar card card--dark">
          <p className="mono">
            stopWhen: isStepCount({MAX_STEPS}) · steps used: {steps}/{MAX_STEPS}
          </p>
          <meter min={0} max={MAX_STEPS} value={steps} aria-label="Agent steps used" />
          <button type="button" className="btn btn--accent btn--small" onClick={run} disabled={trace.length > 0 && !done}>
            {trace.length ? 'Replay' : 'Run QA agent'}
          </button>
        </div>
        <ol className="trace" aria-live="polite">
          {trace.map((e, i) => (
            <li key={i} className={`trace-item trace-${e.kind}`}>
              {e.kind === 'call' ? (
                <p className="mono">
                  → tool-call <strong>{e.tool}</strong> {e.input}
                </p>
              ) : null}
              {e.kind === 'result' ? (
                <p className="mono">
                  ← {e.tool} <span className={`badge ${e.isError ? 'badge--bad' : 'badge--ok'}`}>isError: {String(e.isError)}</span>
                  <br />
                  {e.text}
                </p>
              ) : null}
              {e.kind === 'approval' ? (
                <div className="card approval">
                  <h3>
                    <span className="tag">tool-approval-request</span> {e.tool}
                  </h3>
                  <CodeBlock label="Proposed patch diff">{e.diff}</CodeBlock>
                  {e.decided ? (
                    <p className="mono">Decision: {e.decided}</p>
                  ) : (
                    <div className="mcp-actions">
                      <button type="button" className="btn btn--small" onClick={() => decide('approved')}>
                        Approve patch
                      </button>
                      <button type="button" className="btn btn--ghost btn--small" onClick={() => decide('denied')}>
                        Deny
                      </button>
                    </div>
                  )}
                </div>
              ) : null}
              {e.kind === 'final' ? <p className="trace-report">{e.text}</p> : null}
            </li>
          ))}
        </ol>
        {pending ? <p className="visually-hidden">Waiting for your approval</p> : null}
      </section>

      <section aria-labelledby="ex22-code">
        <div className="section-head">
          <h2 id="ex22-code">
            <span className="tag">Contract</span>
          </h2>
          <p>packages/qa-agent/src/qaAgent.ts and the browser QA servers.</p>
        </div>
        <div className="grid-2">
          <CodeBlock label="ToolLoopAgent configuration">{`new ToolLoopAgent({
  model,
  instructions: QA_INSTRUCTIONS,
  tools: { scanSecrets, auditWcag, applyPatch },
  stopWhen: isStepCount(15),
  toolApproval: {
    applyPatch: 'user-approval',
    scanSecrets: 'not-applicable',
    auditWcag: 'not-applicable',
  },
});`}</CodeBlock>
          <div>
            <h3>Run it</h3>
            <CodeBlock label="Commands to run the agent">{`# real model + interactive y/N approvals
ANTHROPIC_API_KEY=… npm start -w @lab6/qa-agent -- apps/web/src

# live a11y tree of the Sprint 1 feed via Playwright MCP
npm run snapshot -w @lab6/qa-agent -- \\
  http://localhost:5173/exercises/0-2`}</CodeBlock>
            <p>
              Last run: <span className="badge badge--ok">11 buttons · 0 issues</span>
            </p>
          </div>
        </div>
      </section>

      <section aria-labelledby="ex22-audit">
        <div className="section-head">
          <h2 id="ex22-audit">
            <span className="tag">Guardrails</span>
          </h2>
          <p>What an unbounded agent does vs. this one.</p>
        </div>
        <LegacyCompare
          legacy={[
            'maxSteps (removed) or no stop condition → runaway token spend',
            'Mutating tools execute silently',
            'Screenshots + vision tokens to “look” at the UI',
            'Agent retries a rejected patch in a loop',
          ]}
          modern={[
            'stopWhen: isStepCount(15) + max 5 approval rounds in the CLI',
            "toolApproval: { applyPatch: 'user-approval' } with diff preview",
            'Playwright MCP browser_snapshot → accessibility tree text',
            'Denial is returned to the model as execution-denied; instructions forbid retrying',
          ]}
        />
      </section>
    </>
  );
}
