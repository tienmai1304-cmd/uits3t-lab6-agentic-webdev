import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { connectAuditServer } from './mcpBridge.ts';

const FIXTURES = fileURLToPath(new URL('../../mcp-audit-server/fixtures', import.meta.url));

describe('MCP bridge (real stdio server)', () => {
  it('spawns mcp-audit-server and relays isError + structuredContent', async () => {
    const mcp = await connectAuditServer(FIXTURES);
    try {
      const wcag = await mcp.call('audit_wcag_buttons', { dir: 'planted' });
      expect(wcag.isError).toBe(true);
      expect(wcag.structured).toMatchObject({ violationCount: 1 });
      const clean = await mcp.call('check_env_leaks', { dir: 'clean' });
      expect(clean.isError).toBe(false);
      expect(clean.text).toMatch(/^Clean/);
    } finally {
      await mcp.close();
    }
  }, 20000);
});
