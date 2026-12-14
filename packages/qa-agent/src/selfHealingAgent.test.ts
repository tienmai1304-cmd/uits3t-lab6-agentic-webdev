import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createAuditServer } from '@lab6/mcp-audit-server';
import { Client, InMemoryTransport } from '@modelcontextprotocol/client';
import type { ModelMessage } from 'ai';
import { MockLanguageModelV4 } from 'ai/test';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyUnifiedDiff } from './applyPatch.ts';
import { wrapClient, type McpCaller } from './mcpBridge.ts';
import {
  createSelfHealingAgent,
  createSelfHealingTools,
  MAX_STEPS,
  previewProposal,
  TOOL_APPROVAL,
} from './selfHealingAgent.ts';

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

const FILE = 'src/LegacyPost.tsx';
const LEGACY = [
  'export function LegacyPost({ like }: { like: () => void }) {',
  '  return (',
  '    <div className="post__option" onClick={() => like()}>',
  '      <span>Like</span>',
  '    </div>',
  '  );',
  '}',
  '',
].join('\n');
const PROPOSE = { file: FILE, violation: { rule: 'clickable-non-button', line: 3 } };
const ROUTE_AUDIT = { violationCount: 1, violations: [{ rule: 'button-name', role: 'button', line: 4 }] };

let root: string;
let client: Client;
let mcp: McpCaller;
/** Real MCP server (scan + propose); the browser audit is stubbed so tests need no Chromium. */
let calls: { name: string; args: Record<string, unknown> }[];

beforeEach(async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  root = mkdtempSync(join(tmpdir(), 'heal-'));
  mkdirSync(join(root, 'src'));
  writeFileSync(join(root, FILE), LEGACY);
  client = new Client({ name: 'test-agent', version: '1.0.0' });
  const [c, s] = InMemoryTransport.createLinkedPair();
  await Promise.all([createAuditServer(root).connect(s), client.connect(c)]);
  const real = wrapClient(client);
  calls = [];
  mcp = {
    call: async (name, args) => {
      calls.push({ name, args });
      if (name === 'audit_wcag_route') return { isError: true, text: 'WCAG VIOLATIONS: 1', structured: ROUTE_AUDIT };
      return real.call(name, args);
    },
    close: real.close,
  };
});
afterEach(async () => {
  await client.close();
  vi.restoreAllMocks();
});

const read = () => readFileSync(join(root, FILE), 'utf8');

async function firstApproval(model: MockLanguageModelV4) {
  const agent = createSelfHealingAgent(model, createSelfHealingTools(mcp, root));
  const messages: ModelMessage[] = [{ role: 'user', content: 'Heal /homework/1' }];
  const first = await agent.generate({ messages });
  messages.push(...first.responseMessages);
  const req = first.content.find((p) => p.type === 'tool-approval-request');
  if (req?.type !== 'tool-approval-request') throw new Error('expected an approval request');
  return { agent, messages, first, req };
}

describe('self-healing agent: approval policy', () => {
  it('runs read-only tools autonomously and gates only propose_a11y_patch', () => {
    expect(TOOL_APPROVAL).toEqual({
      scan_env_secrets: 'not-applicable',
      audit_wcag_route: 'not-applicable',
      propose_a11y_patch: 'user-approval',
    });
  });

  it('pauses on propose_a11y_patch: approval required, file untouched, read-only tools already ran', async () => {
    const model = new MockLanguageModelV4({
      doGenerate: [
        toolCall('scan_env_secrets', { dir: 'src' }),
        toolCall('audit_wcag_route', { route: '/homework/1', waitForText: 'Sign in' }),
        toolCall('propose_a11y_patch', PROPOSE),
      ],
    });
    const { first, req } = await firstApproval(model);
    expect(req.toolCall.toolName).toBe('propose_a11y_patch');
    expect(req.isAutomatic).toBeFalsy();
    expect(first.steps).toHaveLength(3);
    expect(calls.map((c) => c.name)).toEqual(['scan_env_secrets', 'audit_wcag_route']);
    expect(calls[1]?.args).toEqual({ url: 'http://localhost:5173/homework/1', waitForText: 'Sign in' });
    expect(read()).toBe(LEGACY);
  });

  it('applies the MCP diff only after the human approves', async () => {
    const model = new MockLanguageModelV4({
      doGenerate: [toolCall('propose_a11y_patch', PROPOSE), text('Patched 1 file.')],
    });
    const { agent, messages, req } = await firstApproval(model);
    messages.push({ role: 'tool', content: [{ type: 'tool-approval-response', approvalId: req.approvalId, approved: true }] });
    const second = await agent.generate({ messages });

    expect(read()).toContain('<button type="button" className="post__option" onClick={() => like()}>');
    expect(read()).toContain('    </button>');
    // Approved calls execute before the next model step; their result is a tool message.
    const result = second.responseMessages
      .flatMap((m) => (m.role === 'tool' ? m.content : []))
      .find((p) => p.type === 'tool-result' && p.toolName === 'propose_a11y_patch');
    expect(result?.type === 'tool-result' && result.output).toMatchObject({ type: 'json', value: { ok: true, applied: true, file: FILE } });
    expect(second.text).toBe('Patched 1 file.');
  });

  it('never writes a denied patch (and never even asks the server for the diff)', async () => {
    const model = new MockLanguageModelV4({
      doGenerate: [toolCall('propose_a11y_patch', PROPOSE), text('Patch denied; reporting only.')],
    });
    const { agent, messages, req } = await firstApproval(model);
    messages.push({
      role: 'tool',
      content: [{ type: 'tool-approval-response', approvalId: req.approvalId, approved: false, reason: 'Not now' }],
    });
    const second = await agent.generate({ messages });
    expect(read()).toBe(LEGACY);
    expect(calls.filter((c) => c.name === 'propose_a11y_patch')).toHaveLength(0);
    expect(second.text).toBe('Patch denied; reporting only.');
  });

  it(`stops after ${MAX_STEPS} steps even if the model never stops calling tools`, async () => {
    const model = new MockLanguageModelV4({ doGenerate: async () => toolCall('audit_wcag_route', { route: '/homework/1' }) });
    const agent = createSelfHealingAgent(model, createSelfHealingTools(mcp, root));
    const result = await agent.generate({ prompt: 'loop forever' });
    expect(result.steps).toHaveLength(MAX_STEPS);
    expect(model.doGenerateCalls).toHaveLength(MAX_STEPS);
  });

  it('cannot be steered to another host: route must be a path', async () => {
    const model = new MockLanguageModelV4({
      doGenerate: [toolCall('audit_wcag_route', { route: 'http://evil.example/' }), text('done')],
    });
    const agent = createSelfHealingAgent(model, createSelfHealingTools(mcp, root));
    const result = await agent.generate({ prompt: 'audit' });
    expect(calls).toHaveLength(0);
    expect(result.steps[0]?.content.some((p) => p.type === 'tool-error')).toBe(true);
  });
});

describe('applyUnifiedDiff executor', () => {
  it('applies a previewed diff to a CRLF checkout', async () => {
    writeFileSync(join(root, FILE), LEGACY.replaceAll('\n', '\r\n'));
    const preview = await previewProposal(mcp, { file: FILE, violation: { rule: 'clickable-non-button', line: 3 } });
    if (!preview.ok) throw new Error(preview.message);
    const res = await applyUnifiedDiff(root, FILE, preview.diff);
    expect(res.ok).toBe(true);
    expect(read()).toMatch(/<button type="button"[^\n]*\r\n/);
  });

  it('refuses a stale diff and paths outside the workspace', async () => {
    const preview = await previewProposal(mcp, PROPOSE as Parameters<typeof previewProposal>[1]);
    if (!preview.ok) throw new Error(preview.message);
    writeFileSync(join(root, FILE), 'export const changed = true;\n');
    expect(await applyUnifiedDiff(root, FILE, preview.diff)).toMatchObject({ ok: false, message: /does not apply/ });
    expect(await applyUnifiedDiff(root, '../escape.tsx', preview.diff)).toMatchObject({ ok: false, message: /outside/ });
  });

  it('previewProposal reports server refusals instead of a diff', async () => {
    const res = await previewProposal(mcp, { file: FILE, violation: { rule: 'image-name' } });
    expect(res).toMatchObject({ ok: false, message: expect.stringMatching(/^No patch:/) });
  });
});
