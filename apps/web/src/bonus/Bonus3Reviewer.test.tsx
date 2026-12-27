import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import workflow from '../../../../.github/workflows/pr-review.yml?raw';
import server from '../../../../packages/mcp-pr-reviewer/src/server.ts?raw';
import { BONUSES } from '../data/bonus';
import Bonus3Reviewer from './Bonus3Reviewer';
import { SAMPLE_REVIEW } from './reviewer/sampleReview';

describe('/bonus/3', () => {
  it('is listed between A2 and A4', () => {
    expect(BONUSES.map((b) => b.code)).toEqual(['Bonus A1', 'Bonus A2', 'Bonus A3', 'Bonus A4']);
  });

  it('shows the recorded review, one row per finding, problems first', () => {
    render(<Bonus3Reviewer />);
    const rows = within(screen.getByRole('table', { name: SAMPLE_REVIEW.title })).getAllByRole('row').slice(1);
    expect(rows).toHaveLength(SAMPLE_REVIEW.rows.length);
    expect(within(rows[0]!).getByRole('rowheader')).toHaveTextContent('Problem');
  });

  it('names exactly the tools that the server registers', () => {
    render(<Bonus3Reviewer />);
    const list = within(screen.getByRole('region', { name: 'MCP tools' })).getAllByRole('heading', { level: 3 });
    expect(list.map((h) => h.textContent)).toEqual([...server.matchAll(/registerTool\(\s*'(\w+)'/g)].map((m) => m[1]));
  });

  it('is right about the permissions in the workflow', () => {
    expect(workflow).toContain('pull-requests: write');
    expect(workflow).not.toContain('contents: write');
  });
});
