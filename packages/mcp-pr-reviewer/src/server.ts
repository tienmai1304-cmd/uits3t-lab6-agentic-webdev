import { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { INPUT_FILES, readInput } from './inputs.ts';
import { a11yReport, A11yReportOutput } from './tools/a11yReport.ts';
import { diffRisk, DiffRiskOutput } from './tools/diffRisk.ts';

const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } as const;

/** Findings are the normal answer of a review; isError only means that the tool could not look. */
async function answer<T extends object>(run: () => Promise<T>) {
  try {
    const structuredContent = { ...(await run()) } as Record<string, unknown>;
    return { content: [{ type: 'text' as const, text: JSON.stringify(structuredContent) }], structuredContent };
  } catch (err) {
    return { isError: true, content: [{ type: 'text' as const, text: (err as Error).message }] };
  }
}

/** Read-only tools over the files in `inputDir`. A fresh instance serves each request. */
export function createReviewServer(inputDir: string): McpServer {
  const server = new McpServer({ name: 'mcp-pr-reviewer', version: '1.0.0' });

  server.registerTool(
    'diff_risk_summary',
    {
      title: 'Diff risk summary',
      description:
        'Read-only. Checks the added lines of a unified diff for hardcoded secrets (masked), forbidden imports and APIs, committed .env files, ' +
        'source changes without a test and files that need a careful human look. Leave `diff` out to check the pull request under review.',
      inputSchema: z.object({ diff: z.string().min(1).optional().describe('Unified diff; default: the diff of the pull request') }),
      outputSchema: DiffRiskOutput,
      annotations: READ_ONLY,
    },
    ({ diff }) => answer(async () => diffRisk(diff ?? (await readInput(inputDir, INPUT_FILES.diff)))),
  );

  server.registerTool(
    'a11y_snapshot_report',
    {
      title: 'Accessibility snapshot report',
      description:
        'Read-only. Reads the Playwright accessibility snapshots of the preview build and reports unnamed buttons and links, ' +
        'form controls without a label, images without alt text and heading level jumps, per page.',
      inputSchema: z.object({}),
      outputSchema: A11yReportOutput,
      annotations: READ_ONLY,
    },
    () => answer(() => a11yReport(inputDir)),
  );

  return server;
}
