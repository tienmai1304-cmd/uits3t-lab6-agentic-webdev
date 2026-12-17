import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Dialog } from '../../components/Dialog';
import { ConsentContext, type AskConsent, type ConsentAnswer, type ConsentRequest } from './consent';

interface Pending extends ConsentRequest {
  settle: (answer: ConsentAnswer) => void;
}

/**
 * Shows one consent question at a time. Escape and the close button mean "no". A
 * second question that arrives while one is open is refused, so questions cannot
 * be stacked under a click that was meant for the first.
 */
export function ConsentProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<Pending | null>(null);
  const current = useRef<Pending | null>(null);

  const ask = useCallback<AskConsent>((request, signal) => {
    if (current.current || signal?.aborted) return Promise.resolve('not-asked');
    return new Promise<ConsentAnswer>((resolve) => {
      const cancel = () => entry.settle('not-asked');
      const entry: Pending = {
        ...request,
        settle(answer) {
          if (current.current !== entry) return;
          current.current = null;
          signal?.removeEventListener('abort', cancel);
          setPending(null);
          resolve(answer);
        },
      };
      current.current = entry;
      signal?.addEventListener('abort', cancel, { once: true });
      setPending(entry);
    });
  }, []);

  useEffect(() => () => current.current?.settle('not-asked'), []);

  return (
    <ConsentContext value={ask}>
      {children}
      <Dialog open={pending !== null} title={pending?.title ?? 'Agent request'} onClose={() => pending?.settle('declined')}>
        {pending ? (
          <>
            <p>An AI agent in your browser asked for this. Nothing happens unless you approve it.</p>
            <p>{pending.details}</p>
            <div className="pulse-actions">
              <button type="button" className="btn btn--ghost" onClick={() => pending.settle('declined')}>
                Do not allow
              </button>
              <button type="button" className="btn" onClick={() => pending.settle('approved')}>
                {pending.approveLabel}
              </button>
            </div>
          </>
        ) : null}
      </Dialog>
    </ConsentContext>
  );
}
