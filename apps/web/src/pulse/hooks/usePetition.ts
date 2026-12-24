import { useEffect, useRef } from 'react';
import { hasSignedPetition, signPetition } from '../api';
import type { Dossier } from '../schemas';
import { usePulseDispatch, usePulseState, useSession } from '../state/contexts';
import { selectPetition, visibleCount } from '../state/pulseReducer';
import { SignInRequiredError, useSignedIn } from './useSignedIn';

const TIMEOUT_MS = 10_000;

/** Petition state of one dossier plus an idempotent `sign()`. */
export function usePetition({ _id: id, petitionCount }: Pick<Dossier, '_id' | 'petitionCount'>) {
  const dispatch = usePulseDispatch();
  const petition = selectPetition(usePulseState(), id);
  const { client, user } = useSession();
  const uid = user?.uid ?? null;
  const withToken = useSignedIn();
  /** Kept until the server answers, so "Try again" repeats the same request instead of making a new one. */
  const requestId = useRef<string | null>(null);

  useEffect(() => dispatch({ type: 'petition/synced', id, count: petitionCount }), [dispatch, id, petitionCount]);

  useEffect(() => {
    if (!client || !uid) return;
    const ctrl = new AbortController();
    void (async () => {
      const token = await client.getIdToken();
      if (!token || ctrl.signal.aborted) return;
      const signed = await hasSignedPetition(token, id, ctrl.signal);
      if (signed && !ctrl.signal.aborted) dispatch({ type: 'petition/signed', id });
    })().catch(() => {
      // Unknown status is harmless: signing again is answered with "already signed".
    });
    return () => ctrl.abort();
  }, [client, uid, id, dispatch]);

  /** Resolves to true when the signature is stored. */
  async function sign(): Promise<boolean> {
    if (petition.signed) return true;
    if (petition.optimistic !== null) return false;
    requestId.current ??= crypto.randomUUID();
    const clientRequestId = requestId.current;
    try {
      const result = await withToken((token) => {
        dispatch({ type: 'petition/signing', id });
        return signPetition(token, id, clientRequestId, AbortSignal.timeout(TIMEOUT_MS));
      });
      requestId.current = null;
      dispatch({ type: 'petition/signed', id, count: result.petitionCount });
      return true;
    } catch (err) {
      if (err instanceof SignInRequiredError) return false;
      const timedOut = err instanceof DOMException && err.name === 'TimeoutError';
      const error = timedOut ? 'The server took too long to answer.' : err instanceof Error ? err.message : 'Signing failed.';
      dispatch({ type: 'petition/failed', id, error });
      return false;
    }
  }

  return { ...petition, shown: Math.max(visibleCount(petition), petitionCount), pending: petition.optimistic !== null, sign };
}
