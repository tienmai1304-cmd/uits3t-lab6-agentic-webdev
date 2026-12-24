import { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { auditRoute, defaultLaunch, UrlNotAllowedError, type LaunchBrowser } from './a11y/auditRoute.ts';
import { collectFiles, readGitignore, readInside } from './fs.ts';
import { PATCHABLE_RULES, PatchError, proposeA11yPatch } from './patch/proposeA11yPatch.ts';
import { auditWcagButtons, scanForLeaks } from './scanners/index.ts';
import { scanEnvSecrets } from './secrets/scanEnvSecrets.ts';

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

const SecretsOutput = z.object({
  scannedFiles: z.number().int(),
  leakCount: z.number().int(),
  envFiles: z.array(z.object({ path: z.string(), gitignored: z.boolean() })),
  findings: z.array(
    z.object({
      kind: z.string(),
      severity: z.enum(['high', 'info']),
      detector: z.enum(['regex', 'ast']),
      path: z.string(),
      line: z.number().int(),
      excerpt: z.string(),
    }),
  ),
});

const RouteInput = z.object({
  url: z.string().min(1).describe('Route to audit, e.g. "http://localhost:5173/homework/1". Only localhost / 127.0.0.1 are allowed.'),
  waitForText: z.string().min(1).max(200).optional().describe('Text that must be visible before the snapshot (for lazy routes)'),
  timeoutMs: z.number().int().min(1000).max(60_000).optional(),
});

const RouteOutput = z.object({
  url: z.string(),
  finalUrl: z.string(),
  status: z.number().int().nullable(),
  title: z.string(),
  blockedRequests: z.number().int(),
  violationCount: z.number().int(),
  violations: z.array(
    z.object({
      rule: z.enum(['button-name', 'link-name', 'input-name', 'image-name', 'heading-order']),
      role: z.string(),
      line: z.number().int(),
      path: z.string(),
      snippet: z.string(),
      message: z.string(),
      wcag: z.string(),
    }),
  ),
  stats: z.object({ buttons: z.number().int(), links: z.number().int(), inputs: z.number().int(), headings: z.number().int() }),
});

const PatchInput = z.object({
  file: z.string().min(1).describe('Source file relative to the workspace root, e.g. "apps/web/src/features/feed/EvidencePostCard.tsx"'),
  violation: z.object({
    rule: z.enum(PATCHABLE_RULES).describe('Rule from audit_wcag_buttons or audit_wcag_route'),
    line: z.number().int().positive().optional().describe('Line of the offending element (audit_wcag_buttons gives it)'),
    label: z.string().min(1).max(120).optional().describe('Accessible name to add when it cannot be inferred'),
    state: z.string().regex(/^[A-Za-z_$][\w$.]*$/).optional().describe('State expression for aria-pressed, e.g. "liked"'),
  }),
});

const PatchOutput = z.object({
  file: z.string(),
  rule: z.enum(PATCHABLE_RULES),
  line: z.number().int(),
  description: z.string(),
  diff: z.string(),
  applied: z.literal(false),
});

export interface AuditServerOptions {
  /** Injected in tests; defaults to headless Chromium (MCP_AUDIT_BROWSER_CHANNEL / PW_CHANNEL respected). */
  launchBrowser?: LaunchBrowser;
}

/** Every diagnostic goes to stderr: stdout is reserved for JSON-RPC frames. */
export const log = (...args: unknown[]) => console.error('[mcp-audit]', ...args);

/** Recoverable failure frame: the host LLM sees the message and can retry with fixed input. */
function toolError(message: string) {
  return { isError: true, content: [{ type: 'text' as const, text: message }] };
}

export function createAuditServer(root: string, options: AuditServerOptions = {}): McpServer {
  const launchBrowser = options.launchBrowser ?? defaultLaunch;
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

  server.registerTool(
    'scan_env_secrets',
    {
      title: 'Scan env & secrets',
      description:
        'Read-only. Regex + TypeScript-AST scan of .env, config and source under `dir` for API keys, unmasked tokens, ' +
        'string literals assigned to *key*/*secret*/*token* identifiers, and .env files that .gitignore does not cover ' +
        '(would be committed). Values are always masked. Secrets inside a git-ignored .env are reported as severity "info"; ' +
        'everything else is "high" and counted in leakCount. Returns isError=true when leakCount > 0.',
      inputSchema: DirInput,
      outputSchema: SecretsOutput,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async ({ dir }) => {
      log(`scan_env_secrets dir=${dir}`);
      try {
        const files = await collectFiles(root, dir);
        const report = scanEnvSecrets(files, await readGitignore(root));
        const lines = report.findings.map((f) => `- [${f.severity}] ${f.kind} (${f.detector}) ${f.path}:${f.line} ${f.excerpt}`);
        const summary = report.leakCount
          ? `SECRETS FOUND: ${report.leakCount} high-severity issue(s) in ${report.scannedFiles} file(s)\n${lines.join('\n')}`
          : `Clean: no exposed secrets in ${report.scannedFiles} file(s).${lines.length ? `\n${lines.join('\n')}` : ''}`;
        return { isError: report.leakCount > 0, content: [{ type: 'text', text: summary }], structuredContent: report };
      } catch (err) {
        return toolError(`Scan failed: ${(err as Error).message}`);
      }
    },
  );

  server.registerTool(
    'audit_wcag_route',
    {
      title: 'Audit WCAG of a live route',
      description:
        'Read-only. Opens a local URL (http://localhost:<port> or http://127.0.0.1:<port> only) in headless Playwright, ' +
        "takes the accessibility tree with locator('body').ariaSnapshot() and reports unnamed buttons/links, form controls " +
        'without labels, images without alt text and heading level jumps. Pass waitForText for code-split routes so the ' +
        'snapshot is not taken on a loading placeholder. Requests to non-local hosts are blocked. Returns isError=true when ' +
        'violations are found.',
      inputSchema: RouteInput,
      outputSchema: RouteOutput,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async (input) => {
      log(`audit_wcag_route url=${input.url}`);
      try {
        const report = await auditRoute(input, launchBrowser);
        const summary = report.violationCount
          ? `WCAG VIOLATIONS on ${report.finalUrl}: ${report.violationCount}\n` +
            report.violations.map((v) => `- ${v.rule} (WCAG ${v.wcag}) ${v.snippet} in ${v.path || 'body'}: ${v.message}`).join('\n')
          : `Pass: ${report.finalUrl} has no unnamed controls, unlabelled inputs or heading jumps ` +
            `(${report.stats.buttons} buttons, ${report.stats.links} links, ${report.stats.inputs} inputs, ${report.stats.headings} headings).`;
        return { isError: report.violationCount > 0, content: [{ type: 'text', text: summary }], structuredContent: report };
      } catch (err) {
        const message = err instanceof UrlNotAllowedError ? `Refused: ${err.message}` : `Audit failed: ${(err as Error).message}`;
        return toolError(message);
      }
    },
  );

  server.registerTool(
    'propose_a11y_patch',
    {
      title: 'Propose a11y patch [MUTATING]',
      description:
        'MUTATING (proposes a source change). Builds the smallest fix for one accessibility violation in `file` — clickable ' +
        '<div> → <button type="button">, aria-label on unnamed/icon buttons, links and inputs, aria-pressed on toggles, alt on ' +
        'images — and returns it as a unified diff. This tool itself never writes: the diff may only be applied after explicit ' +
        "human approval (agent policy toolApproval: { propose_a11y_patch: 'user-approval' }).",
      inputSchema: PatchInput,
      outputSchema: PatchOutput,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async ({ file, violation }) => {
      log(`propose_a11y_patch file=${file} rule=${violation.rule}`);
      try {
        const patch = proposeA11yPatch(file, await readInside(root, file), violation);
        return {
          content: [{ type: 'text', text: `${patch.description}\n\n${patch.diff}` }],
          structuredContent: { ...patch, applied: false as const },
        };
      } catch (err) {
        return toolError(err instanceof PatchError ? `No patch: ${err.message}` : `Patch failed: ${(err as Error).message}`);
      }
    },
  );

  return server;
}
