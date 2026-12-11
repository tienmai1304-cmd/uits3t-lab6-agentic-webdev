import { useId, useState } from 'react';
import { auditWcagButtons, scanForLeaks } from '@lab6/mcp-audit-server/scanners';

const PLANTED = `const storage = { secretAccessKey: 'r2-plantedSecretValue-0123456789' };
const API = 'https://lab6-api.herokuapp.com';

export function LegacyPost() {
  return (
    <div className="post__option" onClick={() => like()}>
      <p>Like</p>
    </div>
  );
}`;

const CLEAN = `export function Post({ liked, toggle }: Props) {
  return (
    <button type="button" aria-pressed={liked} aria-label="Like post" onClick={toggle}>
      Like
    </button>
  );
}`;

type Tool = 'check_env_leaks' | 'audit_wcag_buttons';

function callTool(tool: Tool, code: string) {
  const files = [{ path: 'src/Pasted.tsx', content: code }];
  if (tool === 'check_env_leaks') {
    const findings = scanForLeaks(files, '.env');
    return { isError: findings.length > 0, structuredContent: { scannedFiles: 1, leakCount: findings.length, findings } };
  }
  const violations = auditWcagButtons(files);
  return { isError: violations.length > 0, structuredContent: { scannedFiles: 1, violationCount: violations.length, violations } };
}

const TOOLS = [
  { name: 'check_env_leaks', desc: 'Hardcoded keys, private keys, storage secrets, VITE_* secrets, Heroku URLs, un-ignored .env', hint: 'readOnlyHint: true' },
  { name: 'audit_wcag_buttons', desc: 'Clickable <div>/<span>, unnamed buttons, toggles without aria-pressed', hint: 'readOnlyHint: true' },
] as const;

export default function Ex21McpServer() {
  const id = useId();
  const [code, setCode] = useState(PLANTED);
  const [result, setResult] = useState<{ tool: Tool; body: ReturnType<typeof callTool> } | null>(null);

  return (
    <>
      <section aria-labelledby="ex21-tools">
        <div className="section-head">
          <h2 id="ex21-tools">
            <span className="tag">Tools</span>
          </h2>
          <p>
            packages/mcp-audit-server registers two tools with <code>server.registerTool(name, {'{'} inputSchema, outputSchema {'}'}, handler)</code>.
          </p>
        </div>
        <ul className="grid-2 plain-list">
          {TOOLS.map((t, i) => (
            <li key={t.name} className={`card${i === 1 ? ' card--dark' : ''}`}>
              <h3>
                <span className={`tag${i === 1 ? ' tag--light' : ''}`}>{t.name}</span>
              </h3>
              <p>{t.desc}</p>
              <p className="mono">input: {'{ dir: string }'} · {t.hint}</p>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="ex21-try">
        <div className="section-head">
          <h2 id="ex21-try">
            <span className="tag">Run the scanners</span>
          </h2>
          <p>The same scanner code the MCP server uses, running in your browser on pasted source.</p>
        </div>
        <div className="mcp-play">
          <div className="field">
            <label htmlFor={`${id}-code`}>Component source</label>
            <textarea id={`${id}-code`} rows={14} className="mono" value={code} onChange={(e) => setCode(e.target.value)} spellCheck={false} />
            <div className="mcp-actions">
              <button type="button" className="btn btn--ghost btn--small" onClick={() => setCode(PLANTED)}>
                Load planted defects
              </button>
              <button type="button" className="btn btn--ghost btn--small" onClick={() => setCode(CLEAN)}>
                Load clean component
              </button>
            </div>
          </div>
          <div>
            <div className="mcp-actions">
              {TOOLS.map((t) => (
                <button key={t.name} type="button" className="btn btn--small" onClick={() => setResult({ tool: t.name, body: callTool(t.name, code) })}>
                  tools/call {t.name}
                </button>
              ))}
            </div>
            <div aria-live="polite">
              {result ? (
                <>
                  <p>
                    <span className={`badge ${result.body.isError ? 'badge--bad' : 'badge--ok'}`}>
                      isError: {String(result.body.isError)}
                    </span>
                  </p>
                  <pre>{JSON.stringify({ jsonrpc: '2.0', id: 1, result: result.body }, null, 2)}</pre>
                </>
              ) : (
                <p className="muted">Pick a tool to see the JSON-RPC result frame.</p>
              )}
            </div>
          </div>
        </div>
      </section>

      <section aria-labelledby="ex21-run">
        <div className="section-head">
          <h2 id="ex21-run">
            <span className="tag">Connect a host</span>
          </h2>
          <p>Stdio for local agents, Streamable HTTP for remote clients.</p>
        </div>
        <div className="grid-2">
          <div>
            <h3>.mcp.json (repo root)</h3>
            <pre>{`{
  "mcpServers": {
    "mcp-audit": {
      "command": "npx",
      "args": ["tsx", "packages/mcp-audit-server/src/index.ts"],
      "env": { "MCP_AUDIT_ROOT": "." }
    }
  }
}`}</pre>
          </div>
          <div>
            <h3>Transport rules</h3>
            <ul>
              <li>stdio: stdout = JSON-RPC frames only, all logs via console.error</li>
              <li>HTTP: listens on 127.0.0.1:3333/mcp, foreign Origin → 403</li>
              <li>Expected failures return {'{ isError: true, content }'} instead of crashing</li>
              <li>Paths outside MCP_AUDIT_ROOT are refused</li>
            </ul>
            <pre>{`npm run start -w @lab6/mcp-audit-server      # stdio
npm run start:http -w @lab6/mcp-audit-server # HTTP`}</pre>
          </div>
        </div>
      </section>
    </>
  );
}
