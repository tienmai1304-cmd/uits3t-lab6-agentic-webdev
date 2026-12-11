import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { CHECKLIST } from './data';
import { SelfAudit } from './SelfAudit';

describe('SelfAudit', () => {
  beforeEach(() => localStorage.clear());

  it('labels every checkbox, scores progress and survives a remount', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<SelfAudit />);
    expect(screen.getAllByRole('checkbox')).toHaveLength(CHECKLIST.length);
    await user.click(screen.getByLabelText(CHECKLIST[0]!.text));
    await user.click(screen.getByLabelText(CHECKLIST[1]!.text));
    expect(screen.getByText(`Readiness: 2/${CHECKLIST.length} (20%)`)).toBeInTheDocument();
    unmount();
    render(<SelfAudit />);
    expect(screen.getByLabelText(CHECKLIST[0]!.text)).toBeChecked();
  });

  it('reset clears progress', async () => {
    const user = userEvent.setup();
    render(<SelfAudit />);
    await user.click(screen.getByLabelText(CHECKLIST[0]!.text));
    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.getByText(/Readiness: 0\//)).toBeInTheDocument();
  });
});
