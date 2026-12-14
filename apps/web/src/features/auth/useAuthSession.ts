import { useEffect, useState } from 'react';
import type { AuthClient } from './authClient';
import { getAuthClient } from './index';
import { useAuth, type AuthState } from './useAuth';

export interface AuthSession extends AuthState {
  client: AuthClient | null;
}

/** Resolves the shared AuthClient (Firebase or demo) once and subscribes to its auth state. */
export function useAuthSession(): AuthSession {
  const [client, setClient] = useState<AuthClient | null>(null);
  const state = useAuth(client);

  useEffect(() => {
    let alive = true;
    void getAuthClient().then((c) => {
      if (alive) setClient(c);
    });
    return () => {
      alive = false;
    };
  }, []);

  return { client, ...state };
}
