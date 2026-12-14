import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { PostComposer } from './PostComposer';

const png = () => new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'e.png', { type: 'image/png' });

describe('PostComposer', () => {
  it('shows Zod errors for an empty caption and missing image, without publishing', async () => {
    const user = userEvent.setup();
    const onPublish = vi.fn();
    render(<PostComposer onPublish={onPublish} />);
    await user.click(screen.getByRole('button', { name: 'Post evidence' }));
    expect(screen.getByLabelText('Caption')).toHaveAccessibleDescription('Caption is required');
    expect(screen.getByLabelText(/^Image/)).toHaveAttribute('aria-invalid', 'true');
    expect(onPublish).not.toHaveBeenCalled();
  });

  it('rejects disallowed file types', async () => {
    const user = userEvent.setup({ applyAccept: false });
    render(<PostComposer onPublish={vi.fn()} />);
    await user.type(screen.getByLabelText('Caption'), 'svg attempt');
    await user.upload(screen.getByLabelText(/^Image/), new File(['<svg/>'], 'x.svg', { type: 'image/svg+xml' }));
    await user.click(screen.getByRole('button', { name: 'Post evidence' }));
    expect(screen.getByLabelText(/^Image/)).toHaveAccessibleDescription(/Only JPEG, PNG or WebP/);
  });

  it('publishes a parsed draft, shows live progress and resets on success', async () => {
    const user = userEvent.setup();
    let report: (p: number) => void = () => {};
    let finish: () => void = () => {};
    const onPublish = vi.fn((_draft, onProgress: (p: number) => void) => {
      report = onProgress;
      return new Promise<void>((r) => (finish = r));
    });
    render(<PostComposer onPublish={onPublish} />);
    await user.type(screen.getByLabelText('Caption'), '  round 12  ');
    await user.upload(screen.getByLabelText(/^Image/), png());
    await user.click(screen.getByRole('button', { name: 'Post evidence' }));

    expect(onPublish.mock.calls[0]?.[0]).toMatchObject({ caption: 'round 12' });
    report(42);
    expect(await screen.findByRole('progressbar', { name: 'Upload progress' })).toHaveAttribute('value', '42');
    finish();
    await waitFor(() => expect(screen.queryByRole('progressbar')).not.toBeInTheDocument());
    expect(screen.getByLabelText('Caption')).toHaveValue('');
  });

  it('shows a role=alert error when publishing fails', async () => {
    const user = userEvent.setup();
    render(<PostComposer onPublish={vi.fn(async () => Promise.reject(new Error('Sign failed: HTTP 401')))} />);
    await user.type(screen.getByLabelText('Caption'), 'x');
    await user.upload(screen.getByLabelText(/^Image/), png());
    await user.click(screen.getByRole('button', { name: 'Post evidence' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Sign failed: HTTP 401');
  });
});
