import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { PostComposer } from './PostComposer';

const png = () => new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'e.png', { type: 'image/png' });

describe('PostComposer', () => {
  it('shows Zod errors for an empty caption and missing image, without publishing', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<PostComposer onSubmit={onSubmit} />);
    await user.click(screen.getByRole('button', { name: 'Post evidence' }));
    expect(screen.getByLabelText('Caption')).toHaveAccessibleDescription('Caption is required');
    expect(screen.getByLabelText(/^Image/)).toHaveAttribute('aria-invalid', 'true');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('rejects disallowed file types', async () => {
    const user = userEvent.setup({ applyAccept: false });
    render(<PostComposer onSubmit={vi.fn()} />);
    await user.type(screen.getByLabelText('Caption'), 'svg attempt');
    await user.upload(screen.getByLabelText(/^Image/), new File(['<svg/>'], 'x.svg', { type: 'image/svg+xml' }));
    await user.click(screen.getByRole('button', { name: 'Post evidence' }));
    expect(screen.getByLabelText(/^Image/)).toHaveAccessibleDescription(/Only JPEG, PNG or WebP/);
  });

  it('submits a parsed draft and resets the form', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<PostComposer onSubmit={onSubmit} />);
    await user.type(screen.getByLabelText('Caption'), '  round 12  ');
    await user.upload(screen.getByLabelText(/^Image/), png());
    await user.click(screen.getByRole('button', { name: 'Post evidence' }));
    expect(onSubmit.mock.calls[0]?.[0]).toMatchObject({ caption: 'round 12' });
    expect(onSubmit.mock.calls[0]?.[0].file).toBeInstanceOf(File);
    await waitFor(() => expect(screen.getByLabelText('Caption')).toHaveValue(''));
  });

  it('a second submit while the first one is pending sends nothing', async () => {
    const user = userEvent.setup();
    let finish!: () => void;
    const onSubmit = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    render(<PostComposer onSubmit={onSubmit} />);
    await user.type(screen.getByLabelText('Caption'), 'once');
    await user.upload(screen.getByLabelText(/^Image/), png());
    const form = screen.getByRole('form');
    // Both in one task: the button is not disabled yet when the second one arrives.
    act(() => {
      fireEvent.submit(form);
      fireEvent.submit(form);
    });
    expect(screen.getByRole('button', { name: 'Posting…' })).toBeDisabled();
    expect(onSubmit).toHaveBeenCalledTimes(1);
    await act(async () => finish());
    expect(screen.getByRole('button', { name: 'Post evidence' })).toBeEnabled();
  });

  it('shows a role=alert error when publishing fails', async () => {
    const user = userEvent.setup();
    render(<PostComposer onSubmit={vi.fn(async () => Promise.reject(new Error('Sign failed: HTTP 401')))} />);
    await user.type(screen.getByLabelText('Caption'), 'x');
    await user.upload(screen.getByLabelText(/^Image/), png());
    await user.click(screen.getByRole('button', { name: 'Post evidence' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Sign failed: HTTP 401');
  });
});
