import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { expect, test } from '@playwright/test';

/** `npm run qa:pulse -- --offline`: the read-only half of the QA agent, through the real MCP server. */
test('the QA agent finds no problem on any Pulse page', async ({ baseURL }) => {
  test.setTimeout(120_000);
  const args = ['--import', 'tsx', 'packages/qa-agent/src/healCli.ts', '--suite', 'pulse', '--offline', '--base-url', baseURL!];
  // Rejects when the CLI exits with a code other than 0.
  const { stdout } = await promisify(execFile)(process.execPath, args);
  expect(stdout.match(/^Pass: /gm)).toHaveLength(5);
  expect(stdout).toContain('0 with problems');
});
