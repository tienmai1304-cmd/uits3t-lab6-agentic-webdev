import agentsMd from '../../../../AGENTS.md?raw';
import ciYml from '../../../../.github/workflows/ci.yml?raw';
import { CodeBlock } from '../components/CodeBlock';

const GATES = [
  { n: '01', name: 'Typecheck', cmd: 'npm run typecheck', what: 'tsc --noEmit in all 4 workspaces (strict, noUncheckedIndexedAccess)' },
  { n: '02', name: 'Lint', cmd: 'npm run lint', what: 'ESLint 9: typescript-eslint, react-hooks, jsx-a11y, forbidden legacy imports, no Heroku URLs' },
  { n: '03', name: 'Secret scan', cmd: 'npm run audit:secrets', what: 'Same scanner as MCP check_env_leaks, over the whole repo' },
  { n: '04', name: 'Vitest', cmd: 'npm test', what: 'Unit + integration: web (jsdom) and node (API, MCP server, agent)' },
  { n: '05', name: 'Playwright', cmd: 'npx playwright test', what: 'Route smoke, user flows, signed upload and axe WCAG 2.2 AA on every route' },
] as const;

const HIERARCHY = [
  { path: 'AGENTS.md', scope: 'Whole repo: setup, pipeline, stack, forbidden patterns, commit rules' },
  { path: 'apps/api/AGENTS.md', scope: 'Overrides for the API: auth guard, Zod errors, upload limits' },
  { path: 'packages/mcp-audit-server/AGENTS.md', scope: 'Overrides for MCP: stdout discipline, isError frames, read-only tools' },
] as const;

export default function Ex31AgentsCi() {
  return (
    <>
      <section aria-labelledby="ex31-gates">
        <div className="section-head">
          <h2 id="ex31-gates">
            <span className="tag">CI gates</span>
          </h2>
          <p>.github/workflows/ci.yml runs these on every push and PR. Merge only when all are green.</p>
        </div>
        <ol className="flow">
          {GATES.map((g, i) => (
            <li key={g.n} className={`flow-step${i % 2 ? ' flow-step--dark' : ''}`}>
              <span className="flow-n mono">{g.n}</span>
              <h3>{g.name}</h3>
              <p>
                <code>{g.cmd}</code>
              </p>
              <p>{g.what}</p>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="ex31-tree">
        <div className="section-head">
          <h2 id="ex31-tree">
            <span className="tag">AGENTS.md hierarchy</span>
          </h2>
          <p>The closest AGENTS.md to the file being edited wins, so packages keep their own rules.</p>
        </div>
        <ul className="grid-2 plain-list">
          {HIERARCHY.map((h, i) => (
            <li key={h.path} className={`card${i === 0 ? ' card--dark' : ''}`}>
              <h3 className="mono">{h.path}</h3>
              <p>{h.scope}</p>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="ex31-files">
        <div className="section-head">
          <h2 id="ex31-files">
            <span className="tag">Source files</span>
          </h2>
          <p>Rendered straight from the repository at build time.</p>
        </div>
        <div className="grid-2">
          <div>
            <h3>AGENTS.md</h3>
            <CodeBlock label="AGENTS.md contents">{agentsMd}</CodeBlock>
          </div>
          <div>
            <h3>.github/workflows/ci.yml</h3>
            <CodeBlock label="CI workflow contents">{ciYml}</CodeBlock>
          </div>
        </div>
      </section>
    </>
  );
}
