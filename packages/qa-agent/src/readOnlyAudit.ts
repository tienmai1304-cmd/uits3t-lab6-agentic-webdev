import type { McpCaller } from './mcpBridge.ts';
import type { QaRoute } from './pulseRoutes.ts';

export interface ReadOnlyAuditOptions {
  mcp: McpCaller;
  baseUrl: string;
  routes: readonly QaRoute[];
  scanDirs: readonly string[];
  log: (line: string) => void;
}

/**
 * The part of the agent's job that needs no model: both read-only MCP tools, once per
 * directory and once per route. Returns how many of them reported a problem.
 */
export async function runReadOnlyAudit({ mcp, baseUrl, routes, scanDirs, log }: ReadOnlyAuditOptions): Promise<number> {
  let problems = 0;
  for (const dir of scanDirs) {
    const res = await mcp.call('scan_env_secrets', { dir });
    log(`\n# scan_env_secrets ${dir}\n${res.text}`);
    if (res.isError) problems++;
  }
  for (const { route, waitForText, sources } of routes) {
    const url = `${baseUrl.replace(/\/$/, '')}${route}`;
    const res = await mcp.call('audit_wcag_route', { url, ...(waitForText ? { waitForText } : {}) });
    log(`\n# audit_wcag_route ${url}\n${res.text}`);
    if (!res.isError) continue;
    problems++;
    log(`Source files: ${sources.join(', ')}`);
  }
  return problems;
}
