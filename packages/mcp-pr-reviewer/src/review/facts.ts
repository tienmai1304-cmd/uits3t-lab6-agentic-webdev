import type { Client } from '@modelcontextprotocol/client';
import type { z } from 'zod';
import { A11yReportOutput } from '../tools/a11yReport.ts';
import { DiffRiskOutput } from '../tools/diffRisk.ts';
import { VitalsReportOutput } from '../tools/vitalsReport.ts';

export type Fact<T> = { ok: true; data: T } | { ok: false; error: string };

export interface Facts {
  diff: Fact<z.infer<typeof DiffRiskOutput>>;
  a11y: Fact<z.infer<typeof A11yReportOutput>>;
  vitals: Fact<z.infer<typeof VitalsReportOutput>>;
}

const textOf = (content: unknown) =>
  (Array.isArray(content) ? (content as { type?: string; text?: string }[]) : []).map((c) => (c.type === 'text' ? (c.text ?? '') : '')).join('\n');

async function ask<T>(client: Client, name: string, schema: z.ZodType<T>): Promise<Fact<T>> {
  try {
    const res = await client.callTool({ name, arguments: {} });
    if (res.isError) return { ok: false, error: textOf(res.content) || 'The tool failed' };
    const parsed = schema.safeParse(res.structuredContent);
    return parsed.success ? { ok: true, data: parsed.data } : { ok: false, error: `${name} gave an unexpected answer` };
  } catch (err) {
    return { ok: false, error: (err as Error).message };
  }
}

/** The table is built from these answers, never from what the model says they were. */
export async function collectFacts(client: Client): Promise<Facts> {
  const [diff, a11y, vitals] = await Promise.all([
    ask(client, 'diff_risk_summary', DiffRiskOutput),
    ask(client, 'a11y_snapshot_report', A11yReportOutput),
    ask(client, 'web_vitals_report', VitalsReportOutput),
  ]);
  return { diff, a11y, vitals };
}
