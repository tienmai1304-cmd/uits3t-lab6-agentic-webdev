#!/usr/bin/env node
/**
 * Records the transcript shown on /homework/2.
 *
 *   npm run record:demo -w @lab6/qa-agent
 *
 * Model: a scripted MockLanguageModelV4 (no API key). Everything else is real:
 * the MCP server (in-memory transport), headless Chromium for audit_wcag_route,
 * the diffs from propose_a11y_patch and the applyUnifiedDiff writes into a
 * throwaway fixture workspace. Approve/deny decisions are scripted too.
 */
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createAuditServer } from '@lab6/mcp-audit-server';
import { Client, InMemoryTransport } from '@modelcontextprotocol/client';
import { MockLanguageModelV4 } from 'ai/test';
import { runHealing, type Decision, type PendingPatch } from '../healRun.ts';
import { wrapClient } from '../mcpBridge.ts';
import { createSelfHealingAgent, createSelfHealingTools, MAX_STEPS } from '../selfHealingAgent.ts';
import { toTranscript } from '../transcript.ts';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '../../../..');
const OUT = join(repo, 'apps/web/src/homework/hw2/recordedRun.json');
const ROUTE = '/fixture/post-tools';

const TOOLBAR_TSX = `export function PostTools({ id, thumb, handleDelete }: PostToolsProps) {
  return (
    <section className="post-tools">
      <h2>Post tools</h2>
      <button type="button" className="icon-btn" onClick={handleDelete}>
        <TrashIcon />
      </button>
      <a href={\`/post/\${id}\`}>
        <img src={thumb} />
      </a>
    </section>
  );
}
`;

/** What PostTools renders, served on 127.0.0.1 for the live audit. */
const TOOLBAR_HTML = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Post tools</title></head>
<body><main><h1>Post</h1>
<section class="post-tools"><h2>Post tools</h2>
<button type="button" class="icon-btn"><svg aria-hidden="true" width="16" height="16"></svg></button>
<a href="/post/1"><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw="></a>
</section></main></body></html>`;

const usage = {
  inputTokens: { total: 0, noCache: 0, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 0, text: 0, reasoning: undefined },
};
let id = 0;
const call = (toolName: string, input: object) => ({
  content: [{ type: 'tool-call' as const, toolCallId: `call_${++id}`, toolName, input: JSON.stringify(input) }],
  finishReason: { unified: 'tool-calls' as const, raw: undefined },
  usage,
  warnings: [],
});
const say = (text: string) => ({
  content: [{ type: 'text' as const, text }],
  finishReason: { unified: 'stop' as const, raw: undefined },
  usage,
  warnings: [],
});

const FILE = 'src/PostTools.tsx';
/** The plan a model would follow; each entry answers one model step. */
const PLAN = [
  call('scan_env_secrets', { dir: 'src' }),
  call('audit_wcag_route', { route: ROUTE }),
  call('propose_a11y_patch', { file: FILE, violation: { rule: 'button-name' } }),
  call('propose_a11y_patch', { file: FILE, violation: { rule: 'image-name' } }),
  call('propose_a11y_patch', { file: FILE, violation: { rule: 'link-name', label: 'Open post' } }),
  say(
    [
      'Report for /fixture/post-tools:',
      '- Secrets: 1 high-severity finding (src/LegacyPost.tsx:2, secretAccessKey). Not patched: rotate the key and move it to the server environment.',
      '- WCAG: 3 violations. Patched with approval: icon button named "Delete", link named "Open post".',
      '- Denied: alt="" on the thumbnail. Not retried; it still needs a human-written alt text.',
      '- Next: re-run audit_wcag_route and the Playwright + axe suite on the real route.',
    ].join('\n'),
  ),
];

const DECISIONS: Decision[] = [
  { approved: true, reason: 'Approved by developer' },
  { approved: false, reason: 'alt="" hides the thumbnail; I will write a real description' },
  { approved: true, reason: 'Approved by developer' },
];

const root = mkdtempSync(join(tmpdir(), 'hw2-demo-'));
mkdirSync(join(root, 'src'));
writeFileSync(join(root, FILE), TOOLBAR_TSX);
copyFileSync(join(repo, 'packages/mcp-audit-server/fixtures/planted/src/LegacyPost.tsx'), join(root, 'src/LegacyPost.tsx'));

const http = createServer((req, res) => {
  if (req.url === ROUTE) res.writeHead(200, { 'content-type': 'text/html' }).end(TOOLBAR_HTML);
  else res.writeHead(404).end();
});
await new Promise<void>((ok) => http.listen(0, '127.0.0.1', ok));
const baseUrl = `http://127.0.0.1:${(http.address() as AddressInfo).port}`;

const client = new Client({ name: 'hw2-demo-recorder', version: '1.0.0' });
const [c, s] = InMemoryTransport.createLinkedPair();
await Promise.all([createAuditServer(root).connect(s), client.connect(c)]);
const mcp = wrapClient(client);

try {
  const model = new MockLanguageModelV4({ doGenerate: PLAN });
  const agent = createSelfHealingAgent(model, createSelfHealingTools(mcp, root, { baseUrl }), ROUTE);
  const approvals: (PendingPatch & Decision)[] = [];
  const messages = await runHealing({
    agent,
    mcp,
    prompt: `Audit ${ROUTE} and scan src for secrets, then propose fixes.`,
    decide: async (p) => {
      const d = DECISIONS[approvals.length] ?? { approved: false, reason: 'Not scripted' };
      approvals.push({ ...p, ...d });
      return d;
    },
  });

  const clean = (text: string) =>
    text
      .replaceAll(root, '<fixture>')
      .replaceAll(root.replaceAll('\\', '\\\\'), '<fixture>')
      .replaceAll(root.replaceAll('\\', '/'), '<fixture>')
      .replaceAll(baseUrl, 'http://127.0.0.1:<port>');
  const record = {
    meta: {
      recordedAt: new Date().toISOString().slice(0, 10),
      route: ROUTE,
      model: 'MockLanguageModelV4 (scripted plan, no API key)',
      real: ['MCP server', 'headless Chromium audit', 'propose_a11y_patch diffs', 'applyUnifiedDiff writes'],
      stepCap: MAX_STEPS,
      stepsUsed: PLAN.length,
    },
    approvals: approvals.map((a) => ({
      approvalId: a.approvalId,
      file: a.input.file,
      rule: a.input.violation.rule,
      diff: a.preview.ok ? a.preview.diff : a.preview.message,
      approved: a.approved,
      reason: a.reason,
    })),
    entries: toTranscript(messages),
    after: { file: FILE, content: readFileSync(join(root, FILE), 'utf8') },
  };
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, clean(JSON.stringify(record, null, 2)) + '\n');
  console.error(`Recorded ${record.entries.length} entries, ${approvals.length} approvals → ${OUT}`);
} finally {
  await client.close();
  http.close();
  rmSync(root, { recursive: true, force: true });
}
