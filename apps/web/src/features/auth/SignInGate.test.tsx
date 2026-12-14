import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, describe, expect, it } from 'vitest';
import { createDemoAuthClient } from './demoAuthClient';
import { SignInGate } from './SignInGate';
import { useAuth } from './useAuth';
import type { AuthClient } from './authClient';

beforeAll(() => {
  // jsdom has no modal dialog support; emulate the open/close attribute.
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.removeAttribute('open');
  };
});

function Harness({ client }: { client: AuthClient }) {
  const { user, ready } = useAuth(client);
  return (
    <SignInGate client={client} user={user} ready={ready}>
      {({ user: me }) => <p>Secret feed for {me.displayName}</p>}
    </SignInGate>
  );
}

describe('SignInGate', () => {
  it('opens the AuthForm dialog when signed out and hides the protected content', async () => {
    render(<Harness client={createDemoAuthClient()} />);
    expect(await screen.findByRole('dialog', { name: 'Create account' })).toBeInTheDocument();
    expect(screen.queryByText(/Secret feed/)).not.toBeInTheDocument();
  });

  it('renders the protected content once the user registers', async () => {
    const user = userEvent.setup();
    render(<Harness client={createDemoAuthClient()} />);
    const dialog = await screen.findByRole('dialog', { name: 'Create account' });
    await user.type(screen.getByLabelText('Username'), 'tien');
    await user.type(screen.getByLabelText('Email'), 'tien@uit.edu.vn');
    await user.type(screen.getByLabelText('Password'), 'supersecret');
    await user.type(screen.getByLabelText('Confirm password'), 'supersecret{Enter}');
    expect(await screen.findByText('Secret feed for tien')).toBeInTheDocument();
    expect(dialog).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument();
  });

  it('can switch the dialog to sign-in mode', async () => {
    const user = userEvent.setup();
    render(<Harness client={createDemoAuthClient()} />);
    await screen.findByRole('dialog', { name: 'Create account' });
    await user.click(screen.getByRole('button', { name: 'Sign in instead' }));
    expect(screen.getByRole('dialog', { name: 'Sign in' })).toBeInTheDocument();
  });
});
