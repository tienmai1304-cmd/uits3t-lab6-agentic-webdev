import { useCallback } from 'react';
import { usePulseDispatch, useSession } from '../state/contexts';

export class SignInRequiredError extends Error {
  constructor() {
    super('Sign in first, then try again.');
  }
}

/**
 * Runs a write with a fresh ID token. Signed-out users get the sign-in dialog
 * and a SignInRequiredError, so callers keep the typed input on screen.
 */
export function useSignedIn() {
  const { client } = useSession();
  const dispatch = usePulseDispatch();
  return useCallback(
    async <T>(action: (token: string) => Promise<T>): Promise<T> => {
      const token = (await client?.getIdToken()) ?? null;
      if (!token) {
        dispatch({ type: 'auth/set', open: true });
        throw new SignInRequiredError();
      }
      return action(token);
    },
    [client, dispatch],
  );
}
