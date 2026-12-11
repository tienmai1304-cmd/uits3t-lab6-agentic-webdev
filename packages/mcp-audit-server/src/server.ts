import { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { collectFiles, readGitignore } from './fs.ts';
import { auditWcagButtons, scanForLeaks } from './scanners/index.ts';

const DirInput = z.object({
  dir: z.string().min(1).describe('Directory to scan, relative to the workspace root, e.g. "apps/web/src"'),
});

const LeakOutput = z.object({
  scannedFiles: z.number().int(),
  leakCount: z.number().int(),
  findings: z.array(
    z.object({ kind: z.string(), path: z.string(), line: z.number().int(), excerpt: z.string() }),
  ),
});

const WcagOutput = z.object({
  scannedFiles: z.number().int(),
  violationCount: z.number().int(),
  violations: z.array(
    z.object({ rule: z.string(), path: z.string(), line: z.number().int(), snippet: z.string(), fix: z.string() }),
  ),
});

/** Every diagnostic goes to stderr: stdout is reserved for JSON-RPC frames. */
export const log = (...args: unknown[]) => console.error('[mcp-audit]', ...args);

/** Recoverable failure frame: the host LLM sees the message and can retry with fixed input. */
function toolError(message: string) {
  return { isError: true, content: [{ type: 'text' as const, text: message }] };
}

export function createAuditServer(root: string): McpServer {
  const server = new McpServer({ name: 'mcp-audit-server', version: '2.0.0' });

  server.registerTool(
    'check_env_leaks',
    {
      title: 'Check env leaks',
      description:
        'Read-only scan of source files for hardcoded API keys, private keys, storage secrets, VITE_* secrets, dead *.herokuapp.com URLs and .env files not covered by .gitignore. Returns isError=true when leaks are found.',
      inputSchema: DirInput,
      outputSchema: LeakOutput,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ dir }) => {
      log(`check_env_leaks dir=${dir}`);
      try {
        const files = await collectFiles(root, dir);
        const findings = scanForLeaks(files, await readGitignore(root));
        const structuredContent = { scannedFiles: files.length, leakCount: findings.length, findings };
        const summary = findings.length
          ? `LEAKS FOUND: ${findings.length} issue(s)\n` + findings.map((f) => `- ${f.kind} ${f.path}:${f.line} ${f.excerpt}`).join('\n')
          : `Clean: zero leaked credentials in ${files.length} file(s).`;
        return { isError: findings.length > 0, content: [{ type: 'text', text: summary }], structuredContent };
      } catch (err) {
        return toolError(`Scan failed: ${(err as Error).message}`);
      }
    },
  );

  server.registerTool(
    'audit_wcag_buttons',
    {
      title: 'Audit WCAG buttons',
      description:
        'Read-only static audit of JSX/TSX/HTML: clickable <div>/<span> instead of <button>, buttons without accessible names, toggle buttons missing aria-pressed. Returns isError=true when violations are found.',
      inputSchema: DirInput,
      outputSchema: WcagOutput,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ dir }) => {
      log(`audit_wcag_buttons dir=${dir}`);
      try {
        const files = await collectFiles(root, dir);
        const violations = auditWcagButtons(files);
        const structuredContent = { scannedFiles: files.length, violationCount: violations.length, violations };
        const summary = violations.length
          ? `WCAG VIOLATIONS: ${violations.length}\n` + violations.map((v) => `- ${v.rule} ${v.path}:${v.line} → ${v.fix}`).join('\n')
          : `Pass: no button accessibility violations in ${files.length} file(s).`;
        return { isError: violations.length > 0, content: [{ type: 'text', text: summary }], structuredContent };
      } catch (err) {
        return toolError(`Audit failed: ${(err as Error).message}`);
      }
    },
  );

  return server;
}
