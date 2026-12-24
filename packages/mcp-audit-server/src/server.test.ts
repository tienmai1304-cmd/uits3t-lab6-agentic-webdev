import { Client, InMemoryTransport } from '@modelcontextprotocol/client';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAuditServer } from './server.ts';

const FIXTURES = fileURLToPath(new URL('../fixtures', import.meta.url));

async function connect() {
  const server = createAuditServer(FIXTURES);
  const client = new Client({ name: 'test-host', version: '1.0.0' });
  const [clientT, serverT] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverT), client.connect(clientT)]);
  return { client, server };
}

describe('mcp-audit-server over JSON-RPC', () => {
  let ctx: Awaited<ReturnType<typeof connect>>;
  beforeEach(async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    ctx = await connect();
  });
  afterEach(async () => {
    await ctx.client.close();
    vi.restoreAllMocks();
  });

  it('lists the directory tools with JSON Schemas and read-only annotations', async () => {
    const { tools: all } = await ctx.client.listTools();
    const tools = all.filter((t) => ['audit_wcag_buttons', 'check_env_leaks', 'scan_env_secrets'].includes(t.name));
    expect(tools).toHaveLength(3);
    for (const t of tools) {
      expect(t.inputSchema.properties).toHaveProperty('dir');
      expect(t.outputSchema).toBeDefined();
      expect(t.annotations?.readOnlyHint).toBe(true);
    }
  });

  it('detects the planted secret with isError and structuredContent', async () => {
    const res = await ctx.client.callTool({ name: 'check_env_leaks', arguments: { dir: 'planted' } });
    expect(res.isError).toBe(true);
    const sc = res.structuredContent as { leakCount: number; findings: { kind: string; excerpt: string }[] };
    expect(sc.leakCount).toBe(1);
    expect(sc.findings[0]!.kind).toBe('generic-secret-assignment');
    expect(JSON.stringify(res)).not.toContain('plantedSecretValue-0123456789');
  });

  it('detects the planted clickable div', async () => {
    const res = await ctx.client.callTool({ name: 'audit_wcag_buttons', arguments: { dir: 'planted' } });
    expect(res.isError).toBe(true);
    expect((res.structuredContent as { violationCount: number }).violationCount).toBe(1);
  });

  it('passes the clean fixture', async () => {
    const leaks = await ctx.client.callTool({ name: 'check_env_leaks', arguments: { dir: 'clean' } });
    const wcag = await ctx.client.callTool({ name: 'audit_wcag_buttons', arguments: { dir: 'clean' } });
    expect(leaks.isError).toBeFalsy();
    expect(wcag.isError).toBeFalsy();
  });

  it('returns a recoverable isError frame (not a crash) for missing or escaping paths', async () => {
    const missing = await ctx.client.callTool({ name: 'check_env_leaks', arguments: { dir: 'does-not-exist' } });
    expect(missing.isError).toBe(true);
    expect((missing.content as { text: string }[])[0]!.text).toMatch(/Scan failed/);
    const escape = await ctx.client.callTool({ name: 'audit_wcag_buttons', arguments: { dir: '../../..' } });
    expect((escape.content as { text: string }[])[0]!.text).toMatch(/outside the workspace root/);
    // Server is still alive afterwards.
    expect((await ctx.client.listTools()).tools.length).toBeGreaterThanOrEqual(3);
  });
});
