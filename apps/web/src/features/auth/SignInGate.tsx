import { useState, type ReactNode } from 'react';
import { Dialog } from '../../components/Dialog';
import type { AuthClient, AuthUser } from './authClient';
import { AuthForm } from './AuthForm';

type Mode = 'signin' | 'register';

export interface SignedInSession {
  client: AuthClient;
  user: AuthUser;
}

interface SignInGateProps {
  client: AuthClient | null;
  user: AuthUser | null;
  ready: boolean;
  /** Why to sign in, shown next to the buttons. */
  prompt?: string;
  /** Open the dialog without a click. Off where the gate is only one part of the page. */
  autoOpen?: boolean;
  /** What the gate protects; rendered only with a signed-in user. */
  children: (session: SignedInSession) => ReactNode;
}

/**
 * Signed-in gate: while signed out the page shows the Exercise 0.1 AuthForm in
 * a native <dialog> (opened automatically once, unless `autoOpen` is off) and never renders the children.
 */
export function SignInGate({ client, user, ready, prompt = 'Sign in to see and post evidence.', autoOpen = true, children }: SignInGateProps) {
  // null = the user dismissed the dialog; undefined = not chosen yet (auto-open).
  const [mode, setMode] = useState<Mode | null | undefined>(autoOpen ? undefined : null);

  if (!ready || !client) {
    return (
      <p className="mono muted" aria-live="polite">
        Checking session…
      </p>
    );
  }

  if (user) {
    return (
      <>
        <div className="card auth-panel">
          <p>
            Signed in as <strong>{user.displayName ?? user.email}</strong>
            <span className="mono muted"> · auth: {client.mode}</span>
          </p>
          <button type="button" className="btn btn--ghost btn--small" onClick={() => void client.signOut()}>
            Sign out
          </button>
        </div>
        {children({ client, user })}
      </>
    );
  }

  const defaultMode: Mode = client.mode === 'demo' ? 'register' : 'signin';
  const active = mode === undefined ? defaultMode : mode;
  return (
    <>
      <div className="card auth-panel">
        <p>{prompt}</p>
        <div className="auth-actions">
          <button type="button" className="btn" onClick={() => setMode('signin')}>
            Sign in
          </button>
          <button type="button" className="btn btn--accent" onClick={() => setMode('register')}>
            Create account
          </button>
        </div>
      </div>
      <Dialog open={active !== null} title={active === 'register' ? 'Create account' : 'Sign in'} onClose={() => setMode(null)}>
        {active ? (
          <>
            <AuthForm key={active} client={client} mode={active} onDone={() => setMode(null)} />
            <p className="muted auth-switch">
              {active === 'register' ? 'Already registered?' : 'No account yet?'}{' '}
              <button
                type="button"
                className="btn btn--ghost btn--small"
                onClick={() => setMode(active === 'register' ? 'signin' : 'register')}
              >
                {active === 'register' ? 'Sign in instead' : 'Create an account'}
              </button>
            </p>
          </>
        ) : null}
      </Dialog>
    </>
  );
}
