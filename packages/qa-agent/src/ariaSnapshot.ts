export interface AriaIssue {
  line: string;
  problem: string;
}

/**
 * Parses a Playwright accessibility snapshot (YAML-like text from
 * browser_snapshot) and flags interactive nodes with no accessible name.
 * No screenshots / vision tokens needed: the a11y tree is the source of truth.
 */
export function auditAriaSnapshot(snapshot: string): { buttons: number; issues: AriaIssue[] } {
  const issues: AriaIssue[] = [];
  let buttons = 0;
  for (const raw of snapshot.split('\n')) {
    const line = raw.trim();
    const m = /^- (button|link|textbox|checkbox|combobox)\b(.*)$/.exec(line);
    if (!m) continue;
    const [, role, rest = ''] = m;
    if (role === 'button') buttons++;
    const named = /^\s*"[^"]+"/.test(rest);
    if (!named) issues.push({ line, problem: `${role} has no accessible name` });
  }
  return { buttons, issues };
}
