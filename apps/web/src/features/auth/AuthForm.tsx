import { useId, useState, type FormEvent } from 'react';
import { CredentialsSchema, RegistrationSchema, toFieldErrors } from './schemas';
import type { AuthClient } from './authClient';

type Mode = 'signin' | 'register';
type Field = 'email' | 'password' | 'username' | 'confirmPassword';

interface AuthFormProps {
  client: AuthClient;
  mode: Mode;
  onDone: () => void;
}

/**
 * One form, native onSubmit (Enter key works, no button-level onClick),
 * every input linked to its <label> through useId().
 */
export function AuthForm({ client, mode, onDone }: AuthFormProps) {
  const baseId = useId();
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const fields: { name: Field; label: string; type: string; autoComplete: string }[] = [
    ...(mode === 'register' ? [{ name: 'username' as const, label: 'Username', type: 'text', autoComplete: 'username' }] : []),
    { name: 'email', label: 'Email', type: 'email', autoComplete: 'email' },
    {
      name: 'password',
      label: 'Password',
      type: 'password',
      autoComplete: mode === 'register' ? 'new-password' : 'current-password',
    },
    ...(mode === 'register'
      ? [{ name: 'confirmPassword' as const, label: 'Confirm password', type: 'password', autoComplete: 'new-password' }]
      : []),
  ];

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    const raw = Object.fromEntries(new FormData(event.currentTarget));
    const parsed = mode === 'register' ? RegistrationSchema.safeParse(raw) : CredentialsSchema.safeParse(raw);
    if (!parsed.success) {
      setErrors(toFieldErrors(parsed.error) as Partial<Record<Field, string>>);
      return;
    }
    setErrors({});
    setPending(true);
    try {
      if (mode === 'register') {
        const data = RegistrationSchema.parse(raw);
        await client.register(data.email, data.password, data.username);
      } else {
        await client.signIn(parsed.data.email, parsed.data.password);
      }
      onDone();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setPending(false);
    }
  }

  return (
    <form noValidate onSubmit={handleSubmit} aria-busy={pending}>
      {fields.map((f) => {
        const id = `${baseId}-${f.name}`;
        const errId = `${id}-error`;
        const err = errors[f.name];
        return (
          <div className="field" key={f.name}>
            <label htmlFor={id}>{f.label}</label>
            <input
              id={id}
              name={f.name}
              type={f.type}
              autoComplete={f.autoComplete}
              aria-invalid={err ? true : undefined}
              aria-describedby={err ? errId : undefined}
            />
            {err ? (
              <p id={errId} className="field-error">
                {err}
              </p>
            ) : null}
          </div>
        );
      })}
      {formError ? (
        <p role="alert" className="field-error">
          {formError}
        </p>
      ) : null}
      <button className="btn" type="submit" disabled={pending}>
        {pending ? 'Please wait…' : mode === 'register' ? 'Create account' : 'Sign in'}
      </button>
    </form>
  );
}
