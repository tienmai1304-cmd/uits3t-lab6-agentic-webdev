import { formatNumber } from '../format';
import { usePetition } from '../hooks/usePetition';
import type { Dossier } from '../schemas';
import { usePulseDispatch, useSession } from '../state/contexts';

export function PetitionPanel({ dossier }: { dossier: Dossier }) {
  const { shown, signed, pending, error, sign } = usePetition(dossier);
  const { user } = useSession();
  const dispatch = usePulseDispatch();
  const goal = dossier.petitionGoal;

  async function handleSign() {
    if (await sign()) dispatch({ type: 'notice/set', message: 'Your signature was counted.' });
  }

  return (
    <section className="petition" aria-labelledby="petition-title" aria-busy={pending}>
      <h2 id="petition-title">Petition</h2>
      <p className="petition-count">
        <strong>{formatNumber(shown)}</strong> of {formatNumber(goal)} signatures
      </p>
      <progress className="petition-bar" max={goal} value={Math.min(shown, goal)} aria-label="Signatures towards the goal" />
      {signed ? (
        <p className="petition-done">You signed this petition.</p>
      ) : (
        <button type="button" className="btn btn--accent" disabled={pending} onClick={() => void handleSign()}>
          {pending ? 'Signing…' : error ? 'Try again' : user ? 'Sign the petition' : 'Sign in to add your name'}
        </button>
      )}
      {error ? (
        <p role="alert" className="field-error">
          Your signature was not confirmed. {error} Trying again will not count you twice.
        </p>
      ) : null}
    </section>
  );
}
