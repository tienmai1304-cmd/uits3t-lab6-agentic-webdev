import { parseA11ySnapshot } from '@lab6/mcp-audit-server/a11y';

export interface AriaIssue {
  line: string;
  problem: string;
}

/**
 * Ex 2.2 view over the shared HW2 parser (`parseA11ySnapshot`): counts buttons
 * and lists a11y problems in a Playwright MCP `browser_snapshot`.
 * No screenshots / vision tokens needed: the a11y tree is the source of truth.
 */
export function auditAriaSnapshot(snapshot: string): { buttons: number; issues: AriaIssue[] } {
  const report = parseA11ySnapshot(snapshot);
  return {
    buttons: report.stats.buttons,
    issues: report.violations.map((v) => ({
      line: v.snippet,
      problem: v.rule.endsWith('-name') && v.rule !== 'image-name' ? `${v.role} has no accessible name` : v.message,
    })),
  };
}
