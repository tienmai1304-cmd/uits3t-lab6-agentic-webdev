import { PATCHABLE_RULES } from '@lab6/mcp-audit-server/patch';
import { isStepCount, tool, ToolLoopAgent, type LanguageModel } from 'ai';
import { z } from 'zod';
import { applyUnifiedDiff, type PatchResult } from './applyPatch.ts';
import type { McpCaller } from './mcpBridge.ts';
import { PULSE_ROUTES, type QaRoute } from './pulseRoutes.ts';

/**
 * HW2 self-healing QA agent.
 *
 *  scan_env_secrets    read-only  → MCP scan_env_secrets
 *  audit_wcag_route    read-only  → MCP audit_wcag_route (headless Playwright, localhost only)
 *  propose_a11y_patch  MUTATING   → MCP propose_a11y_patch (diff) + applyUnifiedDiff executor
 *
 * The MCP server never writes. The write happens in this process, and only after a
 * human answers the approval request: `toolApproval.propose_a11y_patch = 'user-approval'`.
 */

/** Hard ceiling on loop iterations (contract: stopWhen isStepCount(15)). */
export const MAX_STEPS = 15;

export const DEFAULT_BASE_URL = 'http://localhost:5173';

/** Where the source of each audited route lives, so the model can pick the file to patch. */
export const ROUTE_SOURCES: Record<string, readonly string[]> = {
  '/homework/1': [
    'apps/web/src/homework/Hw1MediaPlatform.tsx',
    'apps/web/src/features/auth/SignInGate.tsx',
    'apps/web/src/features/feed/PostComposer.tsx',
    'apps/web/src/features/feed/EvidencePostCard.tsx',
    'apps/web/src/features/feed/StoriesStrip.tsx',
    'apps/web/src/features/feed/PostLightbox.tsx',
  ],
  '/homework/2': ['apps/web/src/homework/Hw2McpQaAgent.tsx'],
  '/homework/3': ['apps/web/src/homework/Hw3StreakTracker.tsx', 'apps/web/src/features/streak/StreakTracker.tsx'],
  ...Object.fromEntries(PULSE_ROUTES.map(({ route, sources }) => [route, sources])),
};

export function sourcesFor(route: string): readonly string[] {
  return ROUTE_SOURCES[route] ?? ['apps/web/src'];
}

/** Route paths only: the agent never chooses a host, so it cannot be steered off localhost. */
export const RoutePath = z
  .string()
  .regex(/^\/[\w\-./]*$/, 'A path such as /homework/1')
  .refine((p) => !p.includes('..'), 'No ".." segments');

export const ProposeInput = z.object({
  file: z.string().min(1).describe('Source file relative to the repo root, e.g. apps/web/src/features/feed/EvidencePostCard.tsx'),
  violation: z.object({
    rule: z.enum(PATCHABLE_RULES),
    line: z.number().int().positive().optional(),
    label: z.string().min(1).max(120).optional(),
    state: z.string().regex(/^[A-Za-z_$][\w$.]*$/).optional(),
  }),
});
export type ProposeInput = z.infer<typeof ProposeInput>;

export function toQaRoute(route: string, waitForText?: string): QaRoute {
  return { route, sources: sourcesFor(route), ...(waitForText ? { waitForText } : {}) };
}

export function selfHealingInstructions(routes: readonly QaRoute[]): string {
  return [
    'You are a self-healing QA agent for a React 19 + Express 5 repository.',
    ...routes.map(
      ({ route, waitForText, sources }) =>
        `Target route: ${route}${waitForText ? ` (waitForText: "${waitForText}")` : ''}. Its source files: ${sources.join(', ')}.`,
    ),
    '1. Call scan_env_secrets on apps/web/src and apps/api/src. Never patch secrets: list them for a human to rotate.',
    '2. Call audit_wcag_route once per target route (pass waitForText when one is given).',
    '3. For each violation, call propose_a11y_patch once with the source file and the rule;',
    'pass violation.label when the accessible name cannot be inferred from code.',
    'propose_a11y_patch writes the file only after a human approves the diff.',
    'If a patch is denied or fails, do not retry it: report it.',
    'Finish with a short report: violations found, patches applied, what still needs a human.',
  ].join(' ');
}

/** What the propose_a11y_patch agent tool returns after the human approved it. */
export type ProposeOutcome = PatchResult & { applied: boolean; file: string };

/** Read-only preview: asks the MCP server for the diff (the CLI shows it before asking y/N). */
export async function previewProposal(mcp: McpCaller, input: ProposeInput) {
  const res = await mcp.call('propose_a11y_patch', input);
  const diff = (res.structured as { diff?: unknown } | null)?.diff;
  return res.isError || typeof diff !== 'string' ? { ok: false as const, message: res.text } : { ok: true as const, diff };
}

export interface SelfHealingOptions {
  /** Base URL the dev server runs on; must be localhost (the MCP tool re-checks it). */
  baseUrl?: string;
}

export function createSelfHealingTools(mcp: McpCaller, root: string, opts: SelfHealingOptions = {}) {
  const baseUrl = (opts.baseUrl ?? DEFAULT_BASE_URL).replace(/\/$/, '');
  return {
    scan_env_secrets: tool({
      description: 'Read-only. Scans a directory for leaked keys (regex + TypeScript AST) and .env files that git does not ignore.',
      inputSchema: z.object({ dir: z.string().min(1).describe('Directory relative to the repo root') }),
      execute: async ({ dir }) => mcp.call('scan_env_secrets', { dir }),
    }),
    audit_wcag_route: tool({
      description:
        'Read-only. Opens the route in headless Playwright, takes the aria snapshot and returns WCAG violations ' +
        '(unnamed buttons/links, inputs without labels, images without alt, heading jumps).',
      inputSchema: z.object({
        route: RoutePath.describe('Route path, e.g. /homework/1'),
        waitForText: z.string().min(1).max(200).optional(),
      }),
      execute: async ({ route, waitForText }) =>
        mcp.call('audit_wcag_route', { url: `${baseUrl}${route}`, ...(waitForText ? { waitForText } : {}) }),
    }),
    propose_a11y_patch: tool({
      description:
        'MUTATING. Generates a unified diff that fixes one violation in one source file and, once a human approves, applies it.',
      inputSchema: ProposeInput,
      execute: async (input): Promise<ProposeOutcome> => {
        const proposal = await previewProposal(mcp, input);
        if (!proposal.ok) return { ok: false, applied: false, file: input.file, message: proposal.message };
        const result = await applyUnifiedDiff(root, input.file, proposal.diff);
        return { ...result, applied: result.ok, file: input.file };
      },
    }),
  };
}

export type SelfHealingTools = ReturnType<typeof createSelfHealingTools>;

/** Autonomous policy per tool: what the loop may run without asking. */
export const TOOL_APPROVAL = {
  scan_env_secrets: 'not-applicable',
  audit_wcag_route: 'not-applicable',
  propose_a11y_patch: 'user-approval',
} as const;

/**
 * Bounded loop: stopWhen isStepCount(MAX_STEPS) caps token spend, and the only
 * mutating tool waits for a human decision (tool-approval-request).
 */
export function createSelfHealingAgent(model: LanguageModel, tools: SelfHealingTools, target: string | readonly QaRoute[] = '/homework/1') {
  return new ToolLoopAgent({
    model,
    instructions: selfHealingInstructions(typeof target === 'string' ? [toQaRoute(target)] : target),
    tools,
    stopWhen: isStepCount(MAX_STEPS),
    toolApproval: TOOL_APPROVAL,
  });
}
