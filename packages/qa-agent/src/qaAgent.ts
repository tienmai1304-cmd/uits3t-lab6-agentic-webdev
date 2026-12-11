import { isStepCount, tool, ToolLoopAgent, type LanguageModel } from 'ai';
import { z } from 'zod';
import { applyPatch } from './applyPatch.ts';
import type { McpCaller } from './mcpBridge.ts';

/** Hard ceiling on loop iterations (rubric: stopWhen isStepCount(15)). */
export const MAX_STEPS = 15;

export const QA_INSTRUCTIONS = [
  'You are a QA agent for a React 19 + Express 5 repository.',
  'Use scanSecrets and auditWcag to find leaked credentials and WCAG 2.2 AA button violations.',
  'For each WCAG violation, read the finding and propose the smallest fix with applyPatch',
  '(replace a clickable <div> with <button type="button">, add aria-label or aria-pressed).',
  'Never try to patch secrets: report them so a human rotates the key.',
  'applyPatch requires human approval; if a patch is denied, do not retry the same patch.',
  'Finish with a short report: what you found, what was patched, what needs a human.',
].join(' ');

export function createQaTools(mcp: McpCaller, root: string) {
  return {
    scanSecrets: tool({
      description: 'Read-only. Calls MCP check_env_leaks on a directory and returns structured findings.',
      inputSchema: z.object({ dir: z.string().describe('Directory relative to the repo root') }),
      execute: async ({ dir }) => mcp.call('check_env_leaks', { dir }),
    }),
    auditWcag: tool({
      description: 'Read-only. Calls MCP audit_wcag_buttons on a directory and returns structured violations.',
      inputSchema: z.object({ dir: z.string() }),
      execute: async ({ dir }) => mcp.call('audit_wcag_buttons', { dir }),
    }),
    applyPatch: tool({
      description:
        'MUTATING. Replace exactly one occurrence of `find` with `replace` in `path`. Requires human approval before it runs.',
      inputSchema: z.object({
        path: z.string(),
        find: z.string().min(1),
        replace: z.string(),
      }),
      execute: async (input) => applyPatch(root, input),
    }),
  };
}

export type QaTools = ReturnType<typeof createQaTools>;

/**
 * Bounded autonomous loop:
 *  - stopWhen isStepCount(MAX_STEPS) prevents runaway token spend
 *  - toolApproval gates the only mutating tool behind a human decision
 */
export function createQaAgent(model: LanguageModel, tools: QaTools) {
  return new ToolLoopAgent({
    model,
    instructions: QA_INSTRUCTIONS,
    tools,
    stopWhen: isStepCount(MAX_STEPS),
    toolApproval: {
      applyPatch: 'user-approval',
      scanSecrets: 'not-applicable',
      auditWcag: 'not-applicable',
    },
  });
}
