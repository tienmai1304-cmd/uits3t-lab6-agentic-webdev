import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createAuditServer } from '@lab6/mcp-audit-server';
import { Client, InMemoryTransport } from '@modelcontextprotocol/client';
import { MockLanguageModelV4 } from 'ai/test';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { runHealing, type PendingPatch } from './healRun.ts';
import { wrapClient } from './mcpBridge.ts';
import { createSelfHealingAgent, createSelfHealingTools } from './selfHealingAgent.ts';
import { toTranscript } from './transcript.ts';

const usage = {
  inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 1, text: 1, reasoning: undefined },
};
let n = 0;
const call = (toolName: string, input: object) => ({
  content: [{ type: 'tool-call' as const, toolCallId: `h-${++n}`, toolName, input: JSON.stringify(input) }],
  finishReason: { unified: 'tool-calls' as const, raw: undefined },
  usage,
  warnings: [],
});
const say = (text: string) => ({
  content: [{ type: 'text' as const, text }],
  finishReason: { unified: 'stop' as const, raw: undefined },
  usage,
  warnings: [],
});

const SRC = '<button type="button" onClick={handleDelete}><TrashIcon /></button>\n';
const PROPOSE = { file: 'Toolbar.tsx', violation: { rule: 'icon-button-without-label' } };

let client: Client;
afterEach(async () => {
  await client.close();
  vi.restoreAllMocks();
});

async function setup(script: Parameters<typeof call>[] | 'loop') {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const root = mkdtempSync(join(tmpdir(), 'run-'));
  writeFileSync(join(root, 'Toolbar.tsx'), SRC);
  client = new Client({ name: 'run-test', version: '1.0.0' });
  const [c, s] = InMemoryTransport.createLinkedPair();
  await Promise.all([createAuditServer(root).connect(s), client.connect(c)]);
  const mcp = wrapClient(client);
  const model = new MockLanguageModelV4({
    doGenerate: script === 'loop' ? async () => call('propose_a11y_patch', PROPOSE) : [...script.map((a) => call(...a)), say('Done.')],
  });
  return { root, mcp, agent: createSelfHealingAgent(model, createSelfHealingTools(mcp, root)) };
}

describe('runHealing', () => {
  it('shows the human the MCP diff before asking, applies only on approval, records a transcript', async () => {
    const { root, mcp, agent } = await setup([['propose_a11y_patch', PROPOSE]]);
    const seen: PendingPatch[] = [];
    const messages = await runHealing({
      agent,
      mcp,
      prompt: 'Heal',
      decide: async (p) => {
        seen.push(p);
        expect(readFileSync(join(root, 'Toolbar.tsx'), 'utf8')).toBe(SRC);
        return { approved: true, reason: 'ok' };
      },
    });
    expect(seen).toHaveLength(1);
    expect(seen[0]?.preview).toMatchObject({ ok: true, diff: expect.stringContaining('+<button aria-label="Delete"') });
    expect(readFileSync(join(root, 'Toolbar.tsx'), 'utf8')).toContain('aria-label="Delete"');

    const t = toTranscript(messages);
    expect(t.map((e) => e.kind)).toEqual(['user', 'tool-call', 'approval-request', 'approval-response', 'tool-result', 'assistant']);
    expect(t[4]).toMatchObject({ tool: 'propose_a11y_patch', isError: false, output: { applied: true } });
  });

  it('a denial is recorded and nothing is written', async () => {
    const { root, mcp, agent } = await setup([['propose_a11y_patch', PROPOSE]]);
    const messages = await runHealing({ agent, mcp, prompt: 'Heal', decide: async () => ({ approved: false, reason: 'No' }) });
    expect(readFileSync(join(root, 'Toolbar.tsx'), 'utf8')).toBe(SRC);
    const t = toTranscript(messages);
    expect(t).toContainEqual(expect.objectContaining({ kind: 'approval-response', approved: false, reason: 'No' }));
    expect(t).toContainEqual(expect.objectContaining({ kind: 'tool-result', isError: true, output: { type: 'execution-denied', reason: 'No' } }));
  });

  it('stops asking after maxRounds even if the model keeps proposing', async () => {
    const { mcp, agent } = await setup('loop');
    const decide = vi.fn(async () => ({ approved: false, reason: 'No' }));
    await runHealing({ agent, mcp, prompt: 'Heal', decide, maxRounds: 3 });
    expect(decide).toHaveBeenCalledTimes(2);
  });
});
