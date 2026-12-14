import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import Hw2McpQaAgent from './Hw2McpQaAgent';
import { parseDiff } from './hw2/DiffView';
import { entryKey, RECORDED_RUN } from './hw2/recordedRun';

describe('/homework/2 page', () => {
  it('shows each MCP tool with its permission badge and agent policy', () => {
    render(<Hw2McpQaAgent />);
    const cards = screen.getAllByRole('heading', { level: 3, name: /^(scan_env_secrets|audit_wcag_route|propose_a11y_patch)$/ });
    expect(cards.map((h) => h.textContent)).toEqual(['scan_env_secrets', 'audit_wcag_route', 'propose_a11y_patch']);
    const mutating = cards[2]!.closest('li')!;
    expect(within(mutating).getByText('Mutating · needs approval')).toBeInTheDocument();
    expect(within(mutating).getByText('Needs approval (user-approval)')).toBeInTheDocument();
    expect(within(cards[0]!.closest('li')!).getByText('Read-only')).toBeInTheDocument();
  });

  it('replays the recorded run with approvals, a denial and the final report', () => {
    render(<Hw2McpQaAgent />);
    const run = screen.getByRole('list', { name: 'Recorded agent run' });
    expect(within(run).getAllByText(/paused for a human/)).toHaveLength(3);
    expect(within(run).getAllByText('approved')).toHaveLength(2);
    expect(within(run).getAllByText('denied')).toHaveLength(1);
    expect(within(run).getByText(/^execution-denied: alt=/)).toBeInTheDocument();
    expect(within(run).getByText(/^Report for/)).toBeInTheDocument();
    expect(screen.getByRole('meter', { name: /steps used/ })).toHaveAttribute('value', String(RECORDED_RUN.meta.stepsUsed));
  });

  it('approval demo: nothing is written until you approve; a denial is reported as not written', async () => {
    const user = userEvent.setup();
    render(<Hw2McpQaAgent />);
    expect(screen.getByRole('heading', { name: /Patch 1 of 3/ })).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Your decisions' })).toBeEmptyDOMElement();

    await user.click(screen.getByRole('button', { name: 'Approve patch' }));
    expect(screen.getByRole('status')).toHaveTextContent(/Approved: applyUnifiedDiff writes src\/PostTools\.tsx/);
    await user.click(screen.getByRole('button', { name: 'Deny patch' }));
    expect(screen.getByRole('status')).toHaveTextContent(/not written and the patch is not retried/);
    await user.click(screen.getByRole('button', { name: 'Approve patch' }));

    expect(screen.getByText('2 patches written, 1 denied and left untouched.')).toBeInTheDocument();
    const decisions = within(screen.getByRole('list', { name: 'Your decisions' })).getAllByRole('listitem');
    expect(decisions.map((d) => d.textContent)).toEqual([
      'written button-name in src/PostTools.tsx',
      'not written image-name in src/PostTools.tsx',
      'written link-name in src/PostTools.tsx',
    ]);
    const reset = screen.getByRole('button', { name: 'Reset approval demo' });
    expect(reset).toHaveFocus();
    await user.click(reset);
    expect(screen.getByRole('heading', { name: /Patch 1 of 3/ })).toBeInTheDocument();
  });

  it('uses stable, unique keys for transcript entries and diff lines', () => {
    const keys = RECORDED_RUN.entries.map(entryKey);
    expect(new Set(keys).size).toBe(keys.length);
    for (const a of RECORDED_RUN.approvals) {
      const lines = parseDiff(a.diff);
      expect(new Set(lines.map((l) => l.key)).size).toBe(lines.length);
      expect(lines.filter((l) => l.kind === 'add')).toHaveLength(1);
    }
  });
});
