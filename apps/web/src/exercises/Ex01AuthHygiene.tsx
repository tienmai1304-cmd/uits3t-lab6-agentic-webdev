import { useEffect, useState } from 'react';
import { Dialog } from '../components/Dialog';
import { LegacyCompare } from '../components/LegacyCompare';
import { getAuthClient, type AuthClient } from '../features/auth';
import { AuthForm } from '../features/auth/AuthForm';
import { useAuth } from '../features/auth/useAuth';

type DialogMode = 'signin' | 'register' | null;

export default function Ex01AuthHygiene() {
  const [client, setClient] = useState<AuthClient | null>(null);
  const [dialog, setDialog] = useState<DialogMode>(null);
  const { user, ready } = useAuth(client);

  useEffect(() => {
    let alive = true;
    void getAuthClient().then((c) => {
      if (alive) setClient(c);
    });
    return () => {
      alive = false;
    };
  }, []);

  return (
    <>
      <section aria-labelledby="ex01-demo">
        <div className="section-head">
          <h2 id="ex01-demo">
            <span className="tag">Live demo</span>
          </h2>
          <p>
            Mode: <code>{client?.mode ?? 'loading'}</code>
            {client?.mode === 'demo' ? ' — set VITE_FIREBASE_* in apps/web/.env.local to use real Firebase.' : null}
          </p>
        </div>
        <div className="card auth-panel">
          <p aria-live="polite">
            {!ready ? 'Checking session…' : user ? `Signed in as ${user.displayName ?? user.email}` : 'You are signed out.'}
          </p>
          <div className="auth-actions">
            {user ? (
              <button type="button" className="btn btn--ghost" onClick={() => void client?.signOut()}>
                Sign out
              </button>
            ) : (
              <>
                <button type="button" className="btn" onClick={() => setDialog('signin')} disabled={!client}>
                  Sign in
                </button>
                <button type="button" className="btn btn--accent" onClick={() => setDialog('register')} disabled={!client}>
                  Create account
                </button>
              </>
            )}
          </div>
        </div>
        {client ? (
          <Dialog
            open={dialog !== null}
            title={dialog === 'register' ? 'Create account' : 'Sign in'}
            onClose={() => setDialog(null)}
          >
            {dialog ? <AuthForm key={dialog} client={client} mode={dialog} onDone={() => setDialog(null)} /> : null}
          </Dialog>
        ) : null}
      </section>

      <section aria-labelledby="ex01-audit">
        <div className="section-head">
          <h2 id="ex01-audit">
            <span className="tag">Audit</span>
          </h2>
          <p>Bugs from the legacy Lab 6 handout (p.5, p.18) and what replaced them in this repo.</p>
        </div>
        <LegacyCompare
          legacy={[
            'ReactDOM.render(<App />, root) — removed in React 19, crashes on mount',
            'useEffect(..., [user, username]) re-subscribing onAuthStateChanged on every keystroke',
            'Firebase v8 namespaced firebase.auth() SDK',
            '<center> tags and <Input> fields without associated labels',
            'Button-level onClick submit handlers',
          ]}
          modern={[
            'createRoot(container).render(<StrictMode><App /></StrictMode>) in src/main.tsx',
            'useAuth(client) subscribes once, deps = [client], returns unsubscribe',
            'Firebase modular SDK: getAuth, onAuthStateChanged, signInWithEmailAndPassword',
            'Native <dialog> + <label htmlFor={useId()}> + aria-invalid / aria-describedby',
            'Native <form onSubmit> with Zod safeParse and secrets only via VITE_* env',
          ]}
        />
      </section>
    </>
  );
}
