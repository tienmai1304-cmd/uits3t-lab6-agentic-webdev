import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { startReviewServer, type RunningServer } from './http.ts';

let dir: string;
let server: RunningServer;
let client: Client;
const put = (name: string, content: unknown) => writeFile(join(dir, name), typeof content === 'string' ? content : JSON.stringify(content));
const call = (name: string, args: Record<string, unknown> = {}) => client.callTool({ name, arguments: args });
const textOf = (res: Awaited<ReturnType<typeof call>>) => (res.content as { text: string }[])[0]!.text;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'pr-review-'));
  server = await startReviewServer(dir);
  client = new Client({ name: 'test', version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(server.url));
});
afterEach(async () => {
  await client.close();
  await server.close();
  await rm(dir, { recursive: true });
});

describe('review tools over Streamable HTTP', () => {
  it('offers three tools in snake_case, all read-only', async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(['a11y_snapshot_report', 'diff_risk_summary', 'web_vitals_report']);
    expect(tools.every((t) => t.annotations?.readOnlyHint === true && t.annotations.destructiveHint === false)).toBe(true);
  });

  it('diff_risk_summary reads the pull request, or a diff that is passed in', async () => {
    const diff = 'diff --git a/packages/p/src/a.ts b/packages/p/src/a.ts\n--- a/packages/p/src/a.ts\n+++ b/packages/p/src/a.ts\n@@ -0,0 +1 @@\n+maxSteps: 5,\n';
    await put('pr.diff', '');
    expect((await call('diff_risk_summary')).structuredContent).toMatchObject({ filesChanged: 0 });
    const res = await call('diff_risk_summary', { diff });
    expect(res.isError).toBeFalsy();
    expect(res.structuredContent).toMatchObject({ filesChanged: 1, findingCount: 1 });
  });

  it('a11y_snapshot_report lists violations with their page', async () => {
    await put('a11y-snapshots.json', {
      pages: [
        { route: '/', snapshot: '- main:\n  - heading "Home" [level=1]' },
        { route: '/x', snapshot: '- main:\n  - heading "X" [level=1]\n  - button' },
      ],
    });
    expect((await call('a11y_snapshot_report')).structuredContent).toMatchObject({ pagesChecked: 2, violationCount: 1, violations: [{ route: '/x', rule: 'button-name' }] });
  });

  it('web_vitals_report rates every page and names the worst', async () => {
    await put('web-vitals.json', { pages: [{ route: '/', lcpMs: 2500, inpMs: 200 }, { route: '/x', lcpMs: 4001, inpMs: 201 }, { route: '/y', lcpMs: null, inpMs: null }] });
    const report = (await call('web_vitals_report')).structuredContent as { worst: object; pages: { lcp: string; inp: string }[] };
    expect(report.worst).toEqual({ lcp: 'poor', inp: 'needs improvement' });
    expect(report.pages.map((p) => [p.lcp, p.inp])).toEqual([['good', 'good'], ['poor', 'needs improvement'], ['not measured', 'not measured']]);
  });

  it.each([
    ['a11y_snapshot_report', 'a11y-snapshots.json'],
    ['web_vitals_report', 'web-vitals.json'],
  ])('%s: a missing, broken or empty file is an error, never a pass', async (tool, file) => {
    expect(await call(tool)).toMatchObject({ isError: true });
    for (const content of ['{oops', { pages: [] }, { pages: [{ route: 1 }] }]) {
      await put(file, content);
      const res = await call(tool);
      expect(res.isError).toBe(true);
      expect(textOf(res)).toContain(file);
    }
  });

  it('an empty snapshot is an error too', async () => {
    await put('a11y-snapshots.json', { pages: [{ route: '/blank', snapshot: '' }] });
    const res = await call('a11y_snapshot_report');
    expect(res.isError).toBe(true);
    expect(textOf(res)).toContain('/blank');
  });

  it('a missing diff is an error', async () => {
    const res = await call('diff_risk_summary');
    expect(res.isError).toBe(true);
    expect(textOf(res)).toContain('pr.diff is missing');
  });
});
