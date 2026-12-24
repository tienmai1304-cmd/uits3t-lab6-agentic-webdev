import { CodeBlock } from '../components/CodeBlock';
import { ApprovalDemo } from './hw2/ApprovalDemo';
import { RECORDED_RUN } from './hw2/recordedRun';
import { RunTranscript } from './hw2/RunTranscript';
import { HW2_TOOLS, LIMITS } from './hw2/tools';
import './hw2/hw2.css';

const AGENT_CONFIG = `new ToolLoopAgent({
  model,
  instructions: selfHealingInstructions(route),
  tools: { scan_env_secrets, audit_wcag_route, propose_a11y_patch },
  stopWhen: isStepCount(15),
  toolApproval: {
    scan_env_secrets: 'not-applicable',
    audit_wcag_route: 'not-applicable',
    propose_a11y_patch: 'user-approval',
  },
});`;

const CLI = `# terminal 1: the app under test
npm run dev

# terminal 2: read-only audit (no key needed)
npm run qa:agent -- --route /homework/1 --wait-for "Sign in"

# live agent: diff preview + y/N before every write
ANTHROPIC_API_KEY=… npm run qa:agent -- --route /homework/1 --transcript run.json

# MCP server for any host (stdio; logs go to stderr)
npm start -w @lab6/mcp-audit-server`;

export default function Hw2McpQaAgent() {
  const { meta, entries, approvals } = RECORDED_RUN;
  return (
    <>
      <section aria-labelledby="hw2-tools">
        <div className="section-head">
          <h2 id="hw2-tools">
            <span className="tag">MCP tools</span>
          </h2>
          <p>packages/mcp-audit-server: three typed tools with Zod input and output schemas.</p>
        </div>
        <ul className="hw2-tools plain-list">
          {HW2_TOOLS.map((t) => (
            <li key={t.name} className="card hw2-tool">
              <h3 className="mono">{t.name}</h3>
              <p>
                <span className={`perm perm--${t.permission}`}>{t.permission === 'read-only' ? 'Read-only' : 'Mutating · needs approval'}</span>
              </p>
              <p>{t.does}</p>
              <dl className="hw2-facts">
                <dt>Annotations</dt>
                <dd className="mono">{t.annotations}</dd>
                <dt>Agent policy</dt>
                <dd>{t.policy}</dd>
                <dt>Scope</dt>
                <dd>{t.scope}</dd>
              </dl>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="hw2-agent">
        <div className="section-head">
          <h2 id="hw2-agent">
            <span className="tag">Agent</span>
          </h2>
          <p>packages/qa-agent/src/selfHealingAgent.ts: a bounded loop where only the write is gated.</p>
        </div>
        <div className="grid-2">
          <CodeBlock label="ToolLoopAgent configuration">{AGENT_CONFIG}</CodeBlock>
          <div>
            <h3>Limits</h3>
            <dl className="hw2-facts">
              {LIMITS.map((l) => (
                <div key={l.label}>
                  <dt>{l.label}</dt>
                  <dd>{l.value}</dd>
                </div>
              ))}
            </dl>
            <h3>Run it</h3>
            <CodeBlock label="Commands to run the QA agent">{CLI}</CodeBlock>
          </div>
        </div>
      </section>

      <section aria-labelledby="hw2-run">
        <div className="section-head">
          <h2 id="hw2-run">
            <span className="tag">Recorded run</span>
          </h2>
          <p>
            Route {meta.route} on {meta.recordedAt}. Model: {meta.model}. Real: {meta.real.join(', ')}.
          </p>
        </div>
        <div className="card card--dark agent-bar">
          <p className="mono">
            stopWhen: isStepCount({meta.stepCap}) · steps used: {meta.stepsUsed}/{meta.stepCap}
          </p>
          <meter min={0} max={meta.stepCap} value={meta.stepsUsed} aria-label="Agent steps used in the recorded run" />
        </div>
        <RunTranscript entries={entries} approvals={approvals} />
      </section>

      <section aria-labelledby="hw2-approve">
        <div className="section-head">
          <h2 id="hw2-approve">
            <span className="tag">Approval demo</span>
          </h2>
          <p>Decide the three recorded requests yourself. A denial returns execution-denied and nothing is written.</p>
        </div>
        <ApprovalDemo approvals={approvals} />
      </section>
    </>
  );
}
