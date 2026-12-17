import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { MockLanguageModelV4 } from 'ai/test';
import { describe, expect, it, vi } from 'vitest';
import { runHealing } from './healRun.ts';
import type { McpCaller } from './mcpBridge.ts';
import { PULSE_ROUTES, SEED_DOSSIER } from './pulseRoutes.ts';
import { runReadOnlyAudit } from './readOnlyAudit.ts';
import { createSelfHealingAgent, createSelfHealingTools, MAX_STEPS } from './selfHealingAgent.ts';

const ROOT = resolve(import.meta.dirname, '../../..');
const usage = {
  inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 1, text: 1, reasoning: undefined },
};
let n = 0;
const toolCall = (toolName: string, input: object) => ({
  content: [{ type: 'tool-call' as const, toolCallId: `p-${++n}`, toolName, input: JSON.stringify(input) }],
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

/** Records calls; `broken` is the one route that reports a violation. */
function fakeMcp(broken?: string) {
  const call = vi.fn<McpCaller['call']>(async (name, args) => ({
    isError: Boolean(broken) && name === 'audit_wcag_route' && String(args.url).endsWith(broken!),
    text: name,
    structured: name === 'propose_a11y_patch' ? { diff: '--- a\n+++ b\n' } : null,
  }));
  return { call, close: async () => {} };
}

describe('PULSE_ROUTES', () => {
  it('covers every page in PulseRouter.tsx and points at files that exist', () => {
    const router = readFileSync(join(ROOT, 'apps/web/src/pulse/PulseRouter.tsx'), 'utf8');
    const paths = [...router.matchAll(/<Route path="([^"*]+)"/g)].map((m) => `/pulse/${m[1]!.replace(':id', SEED_DOSSIER)}`);
    expect(PULSE_ROUTES.map((r) => r.route).sort()).toEqual(['/pulse', ...paths].sort());
    for (const file of PULSE_ROUTES.flatMap((r) => r.sources)) expect(existsSync(join(ROOT, file)), file).toBe(true);
  });
});

describe('runReadOnlyAudit', () => {
  it('audits all pages, keeps going after a failure and names the files of the broken page', async () => {
    const mcp = fakeMcp('/pulse/reels');
    const lines: string[] = [];
    const problems = await runReadOnlyAudit({
      mcp,
      baseUrl: 'http://localhost:5173/',
      routes: PULSE_ROUTES,
      scanDirs: ['apps/web/src'],
      log: (l) => lines.push(l),
    });
    expect(problems).toBe(1);
    expect(mcp.call.mock.calls.filter(([name]) => name === 'audit_wcag_route').map(([, args]) => args.url)).toEqual(
      PULSE_ROUTES.map((r) => `http://localhost:5173${r.route}`),
    );
    expect(lines.filter((l) => l.startsWith('Source files'))).toEqual([expect.stringContaining('ReelPlayer.tsx')]);
    expect(mcp.call.mock.calls.map(([name]) => name)).not.toContain('propose_a11y_patch');
  });
});

describe('Pulse QA agent (mocked model)', () => {
  const FILE = 'apps/web/src/pulse/components/ReelPlayer.tsx';

  it('knows every page and its files, and audits without asking', async () => {
    const mcp = fakeMcp();
    const model = new MockLanguageModelV4({
      doGenerate: [...PULSE_ROUTES.map(({ route }) => toolCall('audit_wcag_route', { route })), say('All pages pass.')],
    });
    const agent = createSelfHealingAgent(model, createSelfHealingTools(mcp, ROOT), PULSE_ROUTES);
    const decide = vi.fn(async () => ({ approved: true, reason: '' }));
    await runHealing({ agent, mcp, prompt: 'Audit Pulse', decide });
    expect(mcp.call).toHaveBeenCalledTimes(PULSE_ROUTES.length);
    expect(decide).not.toHaveBeenCalled();
    const system = JSON.stringify(model.doGenerateCalls[0]?.prompt);
    for (const { route, sources } of PULSE_ROUTES) {
      expect(system).toContain(`Target route: ${route} `);
      expect(system).toContain(sources[0]);
    }
  });

  it('a patch the developer denies is never applied', async () => {
    const before = readFileSync(join(ROOT, FILE), 'utf8');
    const mcp = fakeMcp('/pulse/reels');
    const model = new MockLanguageModelV4({
      doGenerate: [toolCall('propose_a11y_patch', { file: FILE, violation: { rule: 'icon-button-without-label' } }), say('Reported.')],
    });
    const agent = createSelfHealingAgent(model, createSelfHealingTools(mcp, ROOT), PULSE_ROUTES);
    const decide = vi.fn(async () => ({ approved: false, reason: 'No' }));
    await runHealing({ agent, mcp, prompt: 'Heal Pulse', decide });
    expect(decide).toHaveBeenCalledTimes(1);
    expect(readFileSync(join(ROOT, FILE), 'utf8')).toBe(before);
  });

  it('a model that never stops is cut off', async () => {
    const mcp = fakeMcp();
    const model = new MockLanguageModelV4({ doGenerate: async () => toolCall('audit_wcag_route', { route: '/pulse' }) });
    const agent = createSelfHealingAgent(model, createSelfHealingTools(mcp, ROOT), PULSE_ROUTES);
    const result = await agent.generate({ prompt: 'Loop' });
    expect(result.steps).toHaveLength(MAX_STEPS);
  });
});
