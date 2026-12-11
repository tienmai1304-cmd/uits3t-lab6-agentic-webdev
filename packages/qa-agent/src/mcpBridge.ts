import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

export interface ToolCallOutcome {
  isError: boolean;
  text: string;
  structured: unknown;
}

/** Minimal surface the agent needs from an MCP client (easy to fake in tests). */
export interface McpCaller {
  call(name: string, args: Record<string, unknown>): Promise<ToolCallOutcome>;
  close(): Promise<void>;
}

export function wrapClient(client: Client): McpCaller {
  return {
    async call(name, args) {
      const res = await client.callTool({ name, arguments: args });
      const text = (res.content as { type: string; text?: string }[])
        .filter((c) => c.type === 'text')
        .map((c) => c.text ?? '')
        .join('\n');
      return { isError: Boolean(res.isError), text, structured: res.structuredContent ?? null };
    },
    close: () => client.close(),
  };
}

/** Spawns packages/mcp-audit-server over stdio, exactly like an MCP host would. */
export async function connectAuditServer(root: string): Promise<McpCaller> {
  const require = createRequire(import.meta.url);
  const pkgDir = dirname(require.resolve('@lab6/mcp-audit-server/package.json'));
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ['--import', 'tsx', join(pkgDir, 'src/index.ts')],
    env: { ...process.env, MCP_AUDIT_ROOT: root } as Record<string, string>,
    stderr: 'inherit',
  });
  const client = new Client({ name: 'lab6-qa-agent', version: '1.0.0' });
  await client.connect(transport);
  return wrapClient(client);
}
