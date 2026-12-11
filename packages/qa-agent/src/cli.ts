#!/usr/bin/env node
import { anthropic } from '@ai-sdk/anthropic';
import type { ModelMessage } from 'ai';
import { createInterface } from 'node:readline/promises';
import { resolve } from 'node:path';
import { previewDiff } from './applyPatch.ts';
import { connectAuditServer } from './mcpBridge.ts';
import { createQaAgent, createQaTools } from './qaAgent.ts';

/**
 * Usage: ANTHROPIC_API_KEY=... npm start -w @lab6/qa-agent -- apps/web/src
 * The model id is configurable; default is the current Claude Opus.
 */
const MAX_ROUNDS = 5; // approval round-trips, on top of the per-run step cap
const target = process.argv[2] ?? 'apps/web/src';
const root = resolve(process.env.QA_ROOT ?? process.cwd());
const model = anthropic(process.env.QA_MODEL ?? 'claude-opus-5-5');

const mcp = await connectAuditServer(root);
const agent = createQaAgent(model, createQaTools(mcp, root));
const rl = createInterface({ input: process.stdin, output: process.stdout });
const messages: ModelMessage[] = [
  { role: 'user', content: `Audit "${target}" for leaked secrets and WCAG button violations, then propose fixes.` },
];

try {
  for (let round = 1; round <= MAX_ROUNDS; round++) {
    const result = await agent.generate({ messages });
    messages.push(...result.responseMessages);
    console.log(`\n[round ${round}] ${result.steps.length} step(s)`);
    if (result.text) console.log(result.text);

    const approvals = [];
    for (const part of result.content) {
      if (part.type !== 'tool-approval-request' || part.isAutomatic) continue;
      const input = part.toolCall.input as { path: string; find: string; replace: string };
      console.log(`\nAgent wants to run ${part.toolCall.toolName}:\n${previewDiff(input.path, input.find, input.replace)}`);
      const answer = (await rl.question('Apply this patch? [y/N] ')).trim().toLowerCase();
      approvals.push({
        type: 'tool-approval-response' as const,
        approvalId: part.approvalId,
        approved: answer === 'y',
        reason: answer === 'y' ? 'Approved by developer' : 'Rejected by developer',
      });
    }
    if (approvals.length === 0) break;
    messages.push({ role: 'tool', content: approvals });
  }
} finally {
  rl.close();
  await mcp.close();
}
