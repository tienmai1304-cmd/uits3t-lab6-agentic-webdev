export type Permission = 'read-only' | 'mutating';

export interface ToolCard {
  name: string;
  permission: Permission;
  annotations: string;
  /** Agent policy: what the ToolLoopAgent may do without asking. */
  policy: string;
  scope: string;
  does: string;
}

/** Mirrors packages/mcp-audit-server/src/server.ts and packages/qa-agent/src/selfHealingAgent.ts. */
export const HW2_TOOLS: readonly ToolCard[] = [
  {
    name: 'scan_env_secrets',
    permission: 'read-only',
    annotations: 'readOnlyHint: true · idempotentHint: true · openWorldHint: false',
    policy: 'Autonomous (not-applicable)',
    scope: 'One directory inside MCP_AUDIT_ROOT; output is masked',
    does: 'Regex + TypeScript AST pass for key/secret/token literals, unmasked tokens and .env files git does not ignore.',
  },
  {
    name: 'audit_wcag_route',
    permission: 'read-only',
    annotations: 'readOnlyHint: true · idempotentHint: true · openWorldHint: false',
    policy: 'Autonomous (not-applicable)',
    scope: 'http://localhost / 127.0.0.1 only; other requests are aborted; browser closed in finally',
    does: 'Headless Playwright opens the route, takes the aria snapshot and reports unnamed controls, unlabelled inputs, missing alt and heading jumps.',
  },
  {
    name: 'propose_a11y_patch',
    permission: 'mutating',
    annotations: 'readOnlyHint: false · destructiveHint: false · idempotentHint: true',
    policy: 'Needs approval (user-approval)',
    scope: 'One file inside the workspace; the MCP server returns a unified diff only, the agent writes after approval',
    does: 'Turns a violation into the smallest fix: clickable <div> → <button>, aria-label, aria-pressed, alt.',
  },
];

export const LIMITS = [
  { label: 'Step cap', value: 'stopWhen: isStepCount(15) per generate()' },
  { label: 'Approval rounds', value: '5 per CLI run; the last round never asks' },
  { label: 'Denied patch', value: 'execution-denied → nothing written, not retried' },
  { label: 'Hosts', value: 'Route paths only; MCP re-checks localhost' },
] as const;
