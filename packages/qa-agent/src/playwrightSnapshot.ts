#!/usr/bin/env node
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { auditAriaSnapshot } from './ariaSnapshot.ts';

/**
 * Sprint 3 browser verification: drive @playwright/mcp over stdio, open the
 * Sprint 1 social feed, take an accessibility snapshot and audit live DOM names.
 * Usage: npm run snapshot -w @lab6/qa-agent -- http://localhost:5173/exercises/0-2
 */
const url = process.argv[2] ?? 'http://localhost:5173/exercises/0-2';
// Exercise routes are code-split: wait for real content before snapshotting.
const waitForText = process.argv[3] ?? 'Audit';
const require = createRequire(import.meta.url);
// cli.js is not in the package exports map; resolve it next to package.json.
const cli = join(dirname(require.resolve('@playwright/mcp/package.json')), 'cli.js');

const extra = process.env.PLAYWRIGHT_MCP_EXECUTABLE ? ['--executable-path', process.env.PLAYWRIGHT_MCP_EXECUTABLE] : [];
const transport = new StdioClientTransport({
  command: process.execPath,
  args: [cli, '--headless', '--isolated', ...extra],
  stderr: 'inherit',
});
const client = new Client({ name: 'lab6-snapshot-audit', version: '1.0.0' });
await client.connect(transport);

const textOf = (res: { content: unknown }) =>
  (res.content as { type: string; text?: string }[]).map((c) => c.text ?? '').join('\n');

try {
  await client.callTool({ name: 'browser_navigate', arguments: { url } });
  await client.callTool({ name: 'browser_wait_for', arguments: { text: waitForText } });
  const snap = textOf(await client.callTool({ name: 'browser_snapshot', arguments: {} }));
  if (process.env.DEBUG_SNAPSHOT) console.error(snap);
  const { buttons, issues } = auditAriaSnapshot(snap);
  console.log(`Snapshot of ${url}: ${buttons} button(s), ${issues.length} issue(s)`);
  for (const i of issues) console.log(`  ✗ ${i.problem}: ${i.line}`);
  process.exitCode = issues.length ? 1 : 0;
} finally {
  await client.callTool({ name: 'browser_close', arguments: {} }).catch(() => {});
  await client.close();
}
