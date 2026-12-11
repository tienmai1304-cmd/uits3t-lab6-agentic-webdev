import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AuthForm } from './AuthForm';
import { createDemoAuthClient } from './demoAuthClient';

describe('AuthForm', () => {
  it('links every input to a label (accessible names)', () => {
    render(<AuthForm client={createDemoAuthClient()} mode="register" onDone={() => {}} />);
    for (const name of ['Username', 'Email', 'Password', 'Confirm password']) {
      expect(screen.getByLabelText(name)).toBeInTheDocument();
    }
  });

  it('shows inline Zod errors and marks fields aria-invalid on bad input', async () => {
    const user = userEvent.setup();
    render(<AuthForm client={createDemoAuthClient()} mode="signin" onDone={() => {}} />);
    await user.type(screen.getByLabelText('Email'), 'not-an-email');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    const email = screen.getByLabelText('Email');
    expect(email).toHaveAttribute('aria-invalid', 'true');
    expect(email).toHaveAccessibleDescription(/valid email/);
  });

  it('submits with the Enter key through native onSubmit', async () => {
    const user = userEvent.setup();
    const onDone = vi.fn();
    render(<AuthForm client={createDemoAuthClient()} mode="register" onDone={onDone} />);
    await user.type(screen.getByLabelText('Username'), 'tien');
    await user.type(screen.getByLabelText('Email'), 'tien@uit.edu.vn');
    await user.type(screen.getByLabelText('Password'), 'supersecret');
    await user.type(screen.getByLabelText('Confirm password'), 'supersecret{Enter}');
    await vi.waitFor(() => expect(onDone).toHaveBeenCalledOnce());
  });
});
