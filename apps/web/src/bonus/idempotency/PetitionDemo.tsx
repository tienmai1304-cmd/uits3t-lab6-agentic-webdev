import { useState } from 'react';
import { listDossiers, signPetition } from '../../pulse/api';
import { PetitionPanel } from '../../pulse/components/PetitionPanel';
import { useResource } from '../../pulse/hooks/useResource';
import { useSignedIn } from '../../pulse/hooks/useSignedIn';
import type { Dossier } from '../../pulse/schemas';
import { usePulseDispatch } from '../../pulse/state/contexts';
import { PulseProvider } from '../../pulse/state/PulseProvider';
import '../../pulse/styles/pulse.css';

const REPEATS = 5;

/** What a shaky connection does, on purpose: one signature, sent several times at once with one id. */
function RepeatedSignature({ dossier }: { dossier: Dossier }) {
  const withToken = useSignedIn();
  const dispatch = usePulseDispatch();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState('');

  async function signRepeatedly() {
    setBusy(true);
    setResult('Sending…');
    const clientRequestId = crypto.randomUUID();
    try {
      const answers = await withToken((token) =>
        Promise.all(Array.from({ length: REPEATS }, () => signPetition(token, dossier._id, clientRequestId, AbortSignal.timeout(10_000)))),
      );
      const count = Math.max(...answers.map((a) => a.petitionCount));
      dispatch({ type: 'petition/signed', id: dossier._id, count });
      setResult(`${REPEATS} requests, one signature: the server now counts ${count}.`);
    } catch (err) {
      setResult(err instanceof Error && err.name !== 'TimeoutError' ? err.message : 'The server took too long to answer. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="repeat-demo">
      <button type="button" className="btn btn--ghost" disabled={busy} onClick={() => void signRepeatedly()}>
        Sign with {REPEATS} identical requests
      </button>
      <p role="status">{result}</p>
    </div>
  );
}

function Petition() {
  const { resource, reload } = useResource('bonus1-petition', (signal) => listDossiers({ limit: 1 }, signal));
  if (resource.status === 'loading') return <p className="mono muted">Loading petition…</p>;
  if (resource.status === 'error') {
    return (
      <div role="alert">
        <p className="field-error">{resource.error}</p>
        <button type="button" className="btn btn--ghost btn--small" onClick={reload}>
          Load the petition again
        </button>
      </div>
    );
  }
  const dossier = resource.data.items[0];
  if (!dossier) return <p className="muted">There is no dossier to sign yet.</p>;
  return (
    <div className="card petition-demo">
      <p>
        <strong>{dossier.title}</strong>
      </p>
      <PetitionPanel dossier={dossier} />
      <RepeatedSignature dossier={dossier} />
    </div>
  );
}

/** The S3T Pulse petition as it is, with its own state and endpoint. */
export function PetitionDemo() {
  return (
    <PulseProvider>
      <Petition />
    </PulseProvider>
  );
}
