import { useState } from 'react';
import { Dialog } from '../../components/Dialog';
import { AuthForm } from '../../features/auth/AuthForm';
import { usePulseDispatch, usePulseState, useSession } from '../state/contexts';

/** Sign in / sign out button and the sign-in dialog every "please sign in first" path opens. */
export function AuthControls() {
  const { client, user, ready } = useSession();
  const { authOpen } = usePulseState();
  const dispatch = usePulseDispatch();
  const [chosen, setChosen] = useState<'signin' | 'register' | null>(null);
  // Demo accounts live in memory, so the first useful step there is creating one.
  const mode = chosen ?? (client?.mode === 'demo' ? 'register' : 'signin');
  const close = () => dispatch({ type: 'auth/set', open: false });

  return (
    <>
      {user ? (
        <button type="button" className="btn btn--ghost" onClick={() => void client?.signOut()}>
          Sign out {user.displayName ?? user.email}
        </button>
      ) : (
        <button type="button" className="btn" disabled={!ready} onClick={() => dispatch({ type: 'auth/set', open: true })}>
          Sign in
        </button>
      )}
      <Dialog open={authOpen && !user} title={mode === 'register' ? 'Create account' : 'Sign in'} onClose={close}>
        {client && authOpen ? (
          <>
            <AuthForm key={mode} client={client} mode={mode} onDone={close} />
            <p className="auth-switch">
              <button type="button" className="btn btn--ghost" onClick={() => setChosen(mode === 'register' ? 'signin' : 'register')}>
                {mode === 'register' ? 'I already have an account' : 'Create an account'}
              </button>
            </p>
          </>
        ) : null}
      </Dialog>
    </>
  );
}
