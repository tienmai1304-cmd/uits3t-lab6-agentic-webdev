import { z } from 'zod';
import raw from './recordedRun.json';

/**
 * Transcript recorded by `npm run record:demo -w @lab6/qa-agent` (scripted model,
 * real MCP server, real headless Chromium, real diffs). Validated like any other
 * boundary: if the recorder's shape drifts, the page fails loudly in tests.
 */
const Entry = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('user'), text: z.string() }),
  z.object({ kind: z.literal('assistant'), text: z.string() }),
  z.object({ kind: z.literal('tool-call'), callId: z.string(), tool: z.string(), input: z.unknown() }),
  z.object({ kind: z.literal('tool-result'), callId: z.string(), tool: z.string(), isError: z.boolean(), output: z.unknown() }),
  z.object({ kind: z.literal('approval-request'), approvalId: z.string(), callId: z.string() }),
  z.object({ kind: z.literal('approval-response'), approvalId: z.string(), approved: z.boolean(), reason: z.string().optional() }),
]);
export type TranscriptEntry = z.infer<typeof Entry>;

const Approval = z.object({
  approvalId: z.string(),
  file: z.string(),
  rule: z.string(),
  diff: z.string(),
  approved: z.boolean(),
  reason: z.string(),
});
export type RecordedApproval = z.infer<typeof Approval>;

export const RecordedRunSchema = z.object({
  meta: z.object({
    recordedAt: z.string(),
    route: z.string(),
    model: z.string(),
    real: z.array(z.string()),
    stepCap: z.number().int(),
    stepsUsed: z.number().int(),
  }),
  approvals: z.array(Approval).min(1),
  entries: z.array(Entry).min(1),
  after: z.object({ file: z.string(), content: z.string() }),
});
export type RecordedRun = z.infer<typeof RecordedRunSchema>;

export const RECORDED_RUN: RecordedRun = RecordedRunSchema.parse(raw);

/** Stable, content-derived React key for a transcript entry. */
export function entryKey(e: TranscriptEntry): string {
  switch (e.kind) {
    case 'tool-call':
    case 'tool-result':
      return `${e.kind}:${e.callId}`;
    case 'approval-request':
    case 'approval-response':
      return `${e.kind}:${e.approvalId}`;
    default:
      return `${e.kind}:${e.text.slice(0, 60)}`;
  }
}

/** One-line human summary of a tool output (MCP result, patch result or denial). */
export function summarizeOutput(output: unknown): string {
  if (!output || typeof output !== 'object') return String(output);
  const o = output as Record<string, unknown>;
  if (o.type === 'execution-denied') return `execution-denied: ${typeof o.reason === 'string' ? o.reason : 'denied'}`;
  if (typeof o.text === 'string') return o.text;
  if (typeof o.message === 'string') return o.message;
  return JSON.stringify(output);
}
