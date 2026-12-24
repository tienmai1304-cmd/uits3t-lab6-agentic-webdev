import { useId, useRef, useState, type FormEvent } from 'react';
import { Dialog } from '../../components/Dialog';
import { ReasonSchema, type ModeratedPost } from './api';

interface ReasonFormProps {
  post: ModeratedPost;
  onSubmit: (reason: string) => Promise<void>;
}

function ReasonForm({ post, onSubmit }: ReasonFormProps) {
  const id = useId();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** Stops a second submit before the disabled button is rendered. */
  const sending = useRef(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (sending.current) return;
    const parsed = ReasonSchema.safeParse(new FormData(e.currentTarget).get('reason'));
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check the reason.');
      return;
    }
    setError(null);
    sending.current = true;
    setBusy(true);
    try {
      await onSubmit(parsed.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That did not work. Try again.');
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  return (
    <form onSubmit={(e) => void submit(e)} noValidate>
      <p className="mod-quote">
        “{post.caption}” by @{post.username}
      </p>
      <div className="field">
        <label htmlFor={`${id}-reason`}>Reason</label>
        <textarea
          id={`${id}-reason`}
          name="reason"
          rows={3}
          maxLength={280}
          aria-invalid={error ? true : undefined}
          aria-describedby={`${id}-help${error ? ` ${id}-error` : ''}`}
        />
        <p id={`${id}-help`} className="mod-help">
          Goes into the moderation log and cannot be changed later.
        </p>
        {error ? (
          <p id={`${id}-error`} role="alert" className="field-error">
            {error}
          </p>
        ) : null}
      </div>
      <button type="submit" className="btn btn--accent" disabled={busy}>
        {busy ? 'Saving…' : post.hidden ? 'Restore post' : 'Hide post'}
      </button>
    </form>
  );
}

interface ReasonDialogProps {
  post: ModeratedPost | null;
  onClose: () => void;
  onSubmit: (post: ModeratedPost, reason: string) => Promise<void>;
}

/** Nothing is hidden or restored without a reason. */
export function ReasonDialog({ post, onClose, onSubmit }: ReasonDialogProps) {
  return (
    <Dialog open={post !== null} title={post?.hidden ? 'Restore this post' : 'Hide this post'} onClose={onClose}>
      {post ? <ReasonForm key={post._id} post={post} onSubmit={(reason) => onSubmit(post, reason)} /> : null}
    </Dialog>
  );
}
