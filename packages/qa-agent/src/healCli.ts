#!/usr/bin/env node
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { parseArgs } from 'node:util';
import { z } from 'zod';
import { runHealing } from './healRun.ts';
import { connectAuditServer, type McpCaller } from './mcpBridge.ts';
import { PULSE_ROUTES } from './pulseRoutes.ts';
import { runReadOnlyAudit } from './readOnlyAudit.ts';
import { createSelfHealingAgent, createSelfHealingTools, DEFAULT_BASE_URL, RoutePath, toQaRoute } from './selfHealingAgent.ts';
import { toTranscript } from './transcript.ts';

/**
 * HW2 self-healing QA agent CLI.
 *
 *   npm run qa:agent -- --route /homework/1 [--base-url http://localhost:5173] [--wait-for "Sign in"]
 *                       [--transcript run.json] [--offline]
 *   npm run qa:pulse [-- --offline]          every S3T Pulse page (--suite pulse)
 *
 * With ANTHROPIC_API_KEY set it runs the ToolLoopAgent (max 15 steps per round) and asks
 * y/N before every patch, showing the MCP diff first. Without a key (or with --offline)
 * it runs the two read-only tools once and prints their findings: nothing is written.
 */
const Args = z.object({
  route: RoutePath.default('/homework/1'),
  suite: z.literal('pulse').optional(),
  'base-url': z
    .string()
    .regex(/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/, '--base-url must be http://localhost or http://127.0.0.1')
    .default(process.env.QA_BASE_URL ?? DEFAULT_BASE_URL),
  'wait-for': z.string().min(1).max(200).optional(),
  transcript: z.string().min(1).optional(),
  offline: z.boolean().default(false),
});

const { values } = parseArgs({
  options: {
    route: { type: 'string' },
    suite: { type: 'string' },
    'base-url': { type: 'string' },
    'wait-for': { type: 'string' },
    transcript: { type: 'string' },
    offline: { type: 'boolean' },
  },
  strict: true,
});
const parsed = Args.safeParse(values);
if (!parsed.success) {
  console.error(z.prettifyError(parsed.error));
  process.exit(2);
}
const args = parsed.data;
const root = resolve(process.env.QA_ROOT ?? process.cwd());
const live = !args.offline && Boolean(process.env.ANTHROPIC_API_KEY);
const pulse = args.suite === 'pulse';
const scanDirs = pulse ? ['apps/web/src/pulse', 'apps/api/src/pulse'] : ['apps/web/src', 'apps/api/src'];
const routes = pulse ? PULSE_ROUTES : [toQaRoute(args.route, args['wait-for'])];

const mcp = await connectAuditServer(root);
try {
  if (live) await runLive(mcp);
  else process.exitCode = await runReadOnly(mcp);
} finally {
  await mcp.close();
}

async function runReadOnly(caller: McpCaller): Promise<number> {
  console.log(
    args.offline
      ? 'Offline mode: read-only tools only.'
      : 'ANTHROPIC_API_KEY is not set: running the read-only tools only (set it for the agent loop).',
  );
  const problems = await runReadOnlyAudit({ mcp: caller, baseUrl: args['base-url'], routes, scanDirs, log: console.log });
  console.log(`\n${routes.length} route(s) and ${scanDirs.length} directories checked, ${problems} with problems.`);
  return problems > 0 ? 1 : 0;
}

async function runLive(caller: McpCaller) {
  const { anthropic } = await import('@ai-sdk/anthropic');
  const model = anthropic(process.env.QA_MODEL ?? 'claude-opus-5-5');
  const agent = createSelfHealingAgent(model, createSelfHealingTools(caller, root, { baseUrl: args['base-url'] }), routes);
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const messages = await runHealing({
      agent,
      mcp: caller,
      prompt: `Audit ${routes.map((r) => r.route).join(', ')} and scan ${scanDirs.join(' and ')} for secrets, then propose fixes.`,
      onRound: (round, steps, text) => {
        console.log(`\n[round ${round}] ${steps} step(s)`);
        if (text) console.log(text);
      },
      decide: async ({ input, preview }) => {
        console.log(`\nAgent wants to run propose_a11y_patch on ${input.file} (${input.violation.rule}):`);
        if (!preview.ok) {
          console.log(`  ${preview.message}`);
          return { approved: false, reason: 'No applicable diff' };
        }
        console.log(preview.diff);
        const answer = (await rl.question('Apply this patch? [y/N] ')).trim().toLowerCase();
        return answer === 'y'
          ? { approved: true, reason: 'Approved by developer' }
          : { approved: false, reason: 'Rejected by developer' };
      },
    });
    if (args.transcript) {
      await writeFile(args.transcript, JSON.stringify(toTranscript(messages), null, 2) + '\n');
      console.log(`\nTranscript written to ${args.transcript}`);
    }
  } finally {
    rl.close();
  }
}
