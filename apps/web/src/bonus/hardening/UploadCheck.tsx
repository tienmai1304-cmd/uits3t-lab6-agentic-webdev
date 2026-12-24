import { useId, useState, type FormEvent } from 'react';
import { SignInGate, type SignedInSession } from '../../features/auth/SignInGate';
import { useAuthSession } from '../../features/auth/useAuthSession';
import { checkUpload, describeCheck, type CheckResult } from './checkUpload';

function CheckForm({ client }: SignedInSession) {
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<CheckResult | null>(null);
  const [missing, setMissing] = useState(false);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const file = new FormData(e.currentTarget).get('file');
    const chosen = file instanceof File && file.name !== '';
    setMissing(!chosen);
    setResult(null);
    if (!chosen) return;
    setBusy(true);
    setResult(await checkUpload(await client.getIdToken().catch(() => null), file));
    setBusy(false);
  }

  let message = '';
  if (busy) message = 'Checking…';
  else if (missing) message = 'Choose a file first.';
  else if (result) message = describeCheck(result);

  return (
    <form className="card upload-check" onSubmit={(e) => void handleSubmit(e)} noValidate>
      <div className="field">
        <label htmlFor={id}>File to check</label>
        {/* No `accept`: trying a GIF or a renamed file is the point. */}
        <input id={id} name="file" type="file" aria-describedby={`${id}-help`} />
        <p id={`${id}-help`} className="muted">
          Try a photo, a GIF, or a program renamed to .png. Up to 5 MB.
        </p>
      </div>
      <button type="submit" className="btn">
        Check file
      </button>
      <p role="status" className={result && result.kind !== 'accepted' ? 'upload-verdict field-error' : 'upload-verdict'}>
        {message}
      </p>
    </form>
  );
}

/** Shows what the API's magic-byte and hidden-content checks say about a file. */
export function UploadCheck() {
  const session = useAuthSession();
  return (
    <section aria-labelledby="upload-check-title">
      <div className="section-head">
        <h2 id="upload-check-title">
          <span className="tag">Upload check</span>
        </h2>
        <p>
          The API reads the first bytes instead of trusting the file name, and looks for code hidden in the image. The file is checked but not stored.
        </p>
      </div>
      <SignInGate {...session} autoOpen={false} prompt="Sign in to check a file. The API refuses uploads without an account.">
        {(signedIn) => <CheckForm {...signedIn} />}
      </SignInGate>
    </section>
  );
}
