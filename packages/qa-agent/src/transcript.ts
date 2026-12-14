import type { ModelMessage } from 'ai';

/**
 * Flat, JSON-safe record of an agent run (user prompt, tool calls/results,
 * approval requests/responses, assistant text). The /homework/2 page renders it.
 */
export type TranscriptEntry =
  | { kind: 'user'; text: string }
  | { kind: 'assistant'; text: string }
  | { kind: 'tool-call'; callId: string; tool: string; input: unknown }
  | { kind: 'tool-result'; callId: string; tool: string; isError: boolean; output: unknown }
  | { kind: 'approval-request'; approvalId: string; callId: string }
  | { kind: 'approval-response'; approvalId: string; approved: boolean; reason?: string };

type Part = { type: string } & Record<string, unknown>;

const str = (v: unknown) => (typeof v === 'string' ? v : '');

/** Tool outputs are `{ type: 'json' | 'text' | 'error-text' | 'error-json', value }` or `{ type: 'execution-denied', reason }`. */
function unwrapOutput(output: unknown): { isError: boolean; output: unknown } {
  if (output && typeof output === 'object' && (output as { type?: unknown }).type === 'execution-denied') {
    return { isError: true, output };
  }
  if (output && typeof output === 'object' && 'type' in output && 'value' in output) {
    const { type, value } = output as { type: string; value: unknown };
    return { isError: type.startsWith('error') || isErrorPayload(value), output: value };
  }
  return { isError: isErrorPayload(output), output };
}

/** MCP results carry `isError`; the patch executor reports `ok: false`. */
function isErrorPayload(v: unknown): boolean {
  if (!v || typeof v !== 'object') return false;
  const o = v as { isError?: unknown; ok?: unknown };
  return o.isError === true || o.ok === false;
}

export function toTranscript(messages: readonly ModelMessage[]): TranscriptEntry[] {
  const out: TranscriptEntry[] = [];
  for (const m of messages) {
    if (m.role === 'system') continue;
    if (typeof m.content === 'string') {
      out.push({ kind: m.role === 'user' ? 'user' : 'assistant', text: m.content });
      continue;
    }
    for (const p of m.content as readonly Part[]) {
      switch (p.type) {
        case 'text':
          if (str(p.text).trim()) out.push({ kind: m.role === 'user' ? 'user' : 'assistant', text: str(p.text) });
          break;
        case 'tool-call':
          out.push({ kind: 'tool-call', callId: str(p.toolCallId), tool: str(p.toolName), input: p.input });
          break;
        case 'tool-result':
          out.push({ kind: 'tool-result', callId: str(p.toolCallId), tool: str(p.toolName), ...unwrapOutput(p.output) });
          break;
        case 'tool-approval-request':
          out.push({ kind: 'approval-request', approvalId: str(p.approvalId), callId: str(p.toolCallId) });
          break;
        case 'tool-approval-response': {
          const reason = str(p.reason);
          out.push({ kind: 'approval-response', approvalId: str(p.approvalId), approved: p.approved === true, ...(reason ? { reason } : {}) });
          break;
        }
      }
    }
  }
  return out;
}
