import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ModelMessage } from 'ai';
import { MockLanguageModelV4 } from 'ai/test';
import { describe, expect, it, vi } from 'vitest';
import type { McpCaller } from './mcpBridge.ts';
import { createQaAgent, createQaTools, MAX_STEPS } from './qaAgent.ts';

const usage = {
  inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 1, text: 1, reasoning: undefined },
};
let n = 0;
const toolCall = (toolName: string, input: object) => ({
  content: [{ type: 'tool-call' as const, toolCallId: `call-${++n}`, toolName, input: JSON.stringify(input) }],
  finishReason: { unified: 'tool-calls' as const, raw: undefined },
  usage,
  warnings: [],
});
const text = (t: string) => ({
  content: [{ type: 'text' as const, text: t }],
  finishReason: { unified: 'stop' as const, raw: undefined },
  usage,
  warnings: [],
});

const BAD = `<div className="post__option" onClick={() => like()}>Like</div>`;
const FIX = `<button type="button" onClick={() => like()}>Like</button>`;

function workspace() {
  const root = mkdtempSync(join(tmpdir(), 'qa-'));
  writeFileSync(join(root, 'Post.tsx'), BAD);
  return root;
}

const fakeMcp = (): McpCaller => ({
  call: vi.fn(async () => ({ isError: true, text: 'WCAG VIOLATIONS: 1', structured: { violationCount: 1 } })),
  close: vi.fn(async () => {}),
});

describe('QA ToolLoopAgent', () => {
  it('pauses on applyPatch with an approval request and does NOT touch the file', async () => {
    const root = workspace();
    const mcp = fakeMcp();
    const model = new MockLanguageModelV4({
      doGenerate: [toolCall('auditWcag', { dir: '.' }), toolCall('applyPatch', { path: 'Post.tsx', find: BAD, replace: FIX })],
    });
    const agent = createQaAgent(model, createQaTools(mcp, root));
    const result = await agent.generate({ prompt: 'Audit the repo' });

    expect(mcp.call).toHaveBeenCalledWith('audit_wcag_buttons', { dir: '.' });
    const requests = result.content.filter((p) => p.type === 'tool-approval-request');
    expect(requests).toHaveLength(1);
    expect(readFileSync(join(root, 'Post.tsx'), 'utf8')).toBe(BAD);
  });

  it('applies the patch only after the human approves', async () => {
    const root = workspace();
    const model = new MockLanguageModelV4({
      doGenerate: [toolCall('applyPatch', { path: 'Post.tsx', find: BAD, replace: FIX }), text('Patched 1 file.')],
    });
    const agent = createQaAgent(model, createQaTools(fakeMcp(), root));
    const messages: ModelMessage[] = [{ role: 'user', content: 'Fix the button' }];
    const first = await agent.generate({ messages });
    messages.push(...first.responseMessages);
    const req = first.content.find((p) => p.type === 'tool-approval-request');
    if (req?.type !== 'tool-approval-request') throw new Error('expected approval request');
    messages.push({ role: 'tool', content: [{ type: 'tool-approval-response', approvalId: req.approvalId, approved: true }] });

    const second = await agent.generate({ messages });
    expect(readFileSync(join(root, 'Post.tsx'), 'utf8')).toBe(FIX);
    expect(second.text).toBe('Patched 1 file.');
  });

  it('leaves the file untouched when the human denies', async () => {
    const root = workspace();
    const model = new MockLanguageModelV4({
      doGenerate: [toolCall('applyPatch', { path: 'Post.tsx', find: BAD, replace: FIX }), text('Patch denied; reporting only.')],
    });
    const agent = createQaAgent(model, createQaTools(fakeMcp(), root));
    const messages: ModelMessage[] = [{ role: 'user', content: 'Fix the button' }];
    const first = await agent.generate({ messages });
    messages.push(...first.responseMessages);
    const req = first.content.find((p) => p.type === 'tool-approval-request');
    if (req?.type !== 'tool-approval-request') throw new Error('expected approval request');
    messages.push({
      role: 'tool',
      content: [{ type: 'tool-approval-response', approvalId: req.approvalId, approved: false, reason: 'Not now' }],
    });
    await agent.generate({ messages });
    expect(readFileSync(join(root, 'Post.tsx'), 'utf8')).toBe(BAD);
  });

  it(`stops after ${MAX_STEPS} steps even if the model never stops calling tools`, async () => {
    const mcp = fakeMcp();
    const model = new MockLanguageModelV4({ doGenerate: async () => toolCall('scanSecrets', { dir: '.' }) });
    const agent = createQaAgent(model, createQaTools(mcp, workspace()));
    const result = await agent.generate({ prompt: 'loop forever' });
    expect(result.steps).toHaveLength(MAX_STEPS);
    expect(model.doGenerateCalls).toHaveLength(MAX_STEPS);
  });
});
