import { SAMPLE_REVIEW } from './reviewer/sampleReview';
import './reviewer/reviewer.css';

const REPO = 'https://github.com/tienmai1304-cmd/uits3t-lab6-agentic-webdev';

const STEPS = [
  { n: '01', title: 'Measure', text: 'CI builds a preview of the pull request, takes an accessibility snapshot of every page and records LCP and INP with Chrome DevTools. This job has no secrets.' },
  { n: '02', title: 'Check', text: 'A second job runs the reviewer from the main branch. The pull request is only data to it: a diff and two JSON files.' },
  { n: '03', title: 'Ask the model', text: 'Gemini calls the same tools over Streamable HTTP and adds a summary with at most five notes. Without a key, or when it fails, this step is left out.' },
  { n: '04', title: 'Comment', text: 'One table on the pull request, updated on every push. A person decides: the reviewer cannot approve or merge.' },
] as const;

const TOOLS = [
  { name: 'diff_risk_summary', does: 'Added lines with secrets (masked), forbidden imports and APIs, .env files, source without tests, and files that need a careful look.' },
  { name: 'a11y_snapshot_report', does: 'Buttons and links without a name, form fields without a label, and skipped heading levels in the snapshots.' },
  { name: 'web_vitals_report', does: 'LCP and INP of every page, rated good, needs improvement or poor.' },
] as const;

const GUARDS = [
  { sent: 'An Origin or Host that is not on the list', answer: '403' },
  { sent: 'GET or any method other than POST', answer: '405' },
  { sent: 'Broken JSON, or no supported MCP-Protocol-Version', answer: '400' },
  { sent: 'An unknown MCP method', answer: 'JSON-RPC error -32601' },
] as const;

const LINKS = [
  { label: 'Source code', to: `${REPO}/tree/main/packages/mcp-pr-reviewer` },
  { label: 'Workflow file', to: `${REPO}/blob/main/.github/workflows/pr-review.yml` },
  { label: 'Runs on GitHub', to: `${REPO}/actions/workflows/pr-review.yml` },
] as const;

export default function Bonus3Reviewer() {
  return (
    <>
      <section aria-labelledby="rev-how">
        <div className="section-head">
          <h2 id="rev-how">
            <span className="tag">How it works</span>
          </h2>
          <p>The reviewer runs in GitHub Actions, not on this website. This page explains it and shows an example.</p>
        </div>
        <ol className="flow">
          {STEPS.map((s, i) => (
            <li key={s.n} className={`flow-step${i === 1 ? ' flow-step--dark' : ''}`}>
              <span className="flow-n mono">{s.n}</span>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
            </li>
          ))}
        </ol>
        <div className="rev-links">
          {LINKS.map((l) => (
            <a key={l.to} className="btn btn--ghost" href={l.to} rel="noreferrer" target="_blank">
              {l.label}
            </a>
          ))}
        </div>
      </section>

      <section aria-labelledby="rev-example">
        <div className="section-head">
          <h2 id="rev-example">
            <span className="tag">Example</span>
          </h2>
          <p>Real output of the reviewer for a made-up pull request with planted mistakes, without a model.</p>
        </div>
        <div className="rev-scroll" role="region" aria-labelledby="rev-caption" tabIndex={0}>
          <table className="rev-table">
            <caption id="rev-caption">{SAMPLE_REVIEW.title}</caption>
            <thead>
              <tr>
                <th scope="col">Result</th>
                <th scope="col">Check</th>
                <th scope="col">Where</th>
                <th scope="col">Details</th>
              </tr>
            </thead>
            <tbody>
              {SAMPLE_REVIEW.rows.map((r) => (
                <tr key={`${r.result} ${r.check} ${r.where}`}>
                  <th scope="row" className={r.result === 'Problem' ? 'rev-problem' : undefined}>
                    {r.result}
                  </th>
                  <td>{r.check}</td>
                  <td className="mono">{r.where || 'whole pull request'}</td>
                  <td>{r.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="rev-tools">
        <div className="section-head">
          <h2 id="rev-tools">
            <span className="tag">MCP tools</span>
          </h2>
          <p>Three read-only tools. None takes a file path, writes anything or talks to GitHub.</p>
        </div>
        <ul className="grid-2 plain-list">
          {TOOLS.map((t) => (
            <li key={t.name} className="card rev-tool">
              <h3 className="mono">{t.name}</h3>
              <p>{t.does}</p>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="rev-guards">
        <div className="section-head">
          <h2 id="rev-guards">
            <span className="tag">Server guards</span>
          </h2>
          <p>The server is stateless, has one address, POST /mcp, and listens on 127.0.0.1 only.</p>
        </div>
        <div className="rev-scroll" role="region" aria-labelledby="rev-guards" tabIndex={0}>
          <table className="rev-table" aria-labelledby="rev-guards">
            <thead>
              <tr>
                <th scope="col">Request</th>
                <th scope="col">Answer</th>
              </tr>
            </thead>
            <tbody>
              {GUARDS.map((g) => (
                <tr key={g.sent}>
                  <td>{g.sent}</td>
                  <td>{g.answer}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
