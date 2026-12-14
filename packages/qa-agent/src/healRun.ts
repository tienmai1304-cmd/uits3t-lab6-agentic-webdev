import type { ModelMessage } from 'ai';
import type { McpCaller } from './mcpBridge.ts';
import { ProposeInput, previewProposal, type createSelfHealingAgent } from './selfHealingAgent.ts';

/** Approval round-trips per run, on top of the per-generate isStepCount cap. */
export const MAX_ROUNDS = 5;

export interface PendingPatch {
  approvalId: string;
  input: ProposeInput;
  /** Read-only preview from the MCP server: the exact diff that will be applied. */
  preview: { ok: true; diff: string } | { ok: false; message: string };
}

export interface Decision {
  approved: boolean;
  reason: string;
}

export interface HealRunOptions {
  agent: ReturnType<typeof createSelfHealingAgent>;
  mcp: McpCaller;
  prompt: string;
  /** Asked once per propose_a11y_patch call; nothing is written unless it returns approved. */
  decide: (patch: PendingPatch) => Promise<Decision>;
  onRound?: (round: number, steps: number, text: string) => void;
  maxRounds?: number;
}

/**
 * Drives the agent through its approval pauses. Every pause shows the human the
 * MCP-generated diff first; a denied (or unparseable) request is answered with
 * approved: false, so the executor never runs.
 */
export async function runHealing(opts: HealRunOptions): Promise<ModelMessage[]> {
  const messages: ModelMessage[] = [{ role: 'user', content: opts.prompt }];
  const maxRounds = opts.maxRounds ?? MAX_ROUNDS;
  for (let round = 1; round <= maxRounds; round++) {
    const result = await opts.agent.generate({ messages });
    messages.push(...result.responseMessages);
    opts.onRound?.(round, result.steps.length, result.text);
    // Last round: an approval could never be followed by an execution, so don't ask.
    if (round === maxRounds) break;

    const responses = [];
    for (const part of result.content) {
      if (part.type !== 'tool-approval-request' || part.isAutomatic) continue;
      const parsed = ProposeInput.safeParse(part.toolCall.input);
      const decision: Decision = parsed.success
        ? await opts.decide({ approvalId: part.approvalId, input: parsed.data, preview: await previewProposal(opts.mcp, parsed.data) })
        : { approved: false, reason: 'Invalid patch input' };
      responses.push({ type: 'tool-approval-response' as const, approvalId: part.approvalId, ...decision });
    }
    if (responses.length === 0) break;
    messages.push({ role: 'tool', content: responses });
  }
  return messages;
}
