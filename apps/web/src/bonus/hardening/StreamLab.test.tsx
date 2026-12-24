import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';
import { expect, it } from 'vitest';
import { StreamLab } from './StreamLab';

it.each([
  ['naive', 'batched', 'Naive'],
  ['batched', 'naive', 'Batched'],
])('while %s runs, %s cannot start; stopping reports the run', async (mode, other, title) => {
  const user = userEvent.setup();
  render(<StreamLab />, { wrapper: StrictMode });
  await user.click(screen.getByRole('button', { name: `Run ${mode}` }));
  expect(screen.getByRole('button', { name: `Run ${other}` })).toBeDisabled();
  expect(screen.getByLabelText('Type here while a stream runs')).toHaveFocus();
  const text = screen.getByRole('region', { name: new RegExp(`^${title}.*streamed text$`) });
  await waitFor(() => expect(text.textContent!.length).toBeGreaterThan(20));

  await user.click(screen.getByRole('button', { name: `Stop ${mode} run` }));
  await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(new RegExp(`^${title} run stopped: \\d+ screen updates for \\d+ tokens`)));
  expect(screen.getByRole('button', { name: `Run ${other}` })).toBeEnabled();
  // The words on screen are the tokens that were counted: the last flush lost none.
  const tokens = Number(/for (\d+) tokens/.exec(screen.getByRole('status').textContent!)![1]);
  expect(text.textContent!.trim().split(/\s+/)).toHaveLength(tokens);
});
