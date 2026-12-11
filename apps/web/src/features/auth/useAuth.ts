import { useEffect, useState } from 'react';
import type { AuthClient, AuthUser } from './authClient';

export interface AuthState {
  user: AuthUser | null;
  ready: boolean;
}

/**
 * Subscribes to auth state exactly once per client.
 *
 * Legacy Lab 6 used useEffect(..., [user, username]) so every keystroke in the
 * username field tore down and re-created the onAuthStateChanged listener
 * (a network storm). The only real dependency is the client itself.
 */
export function useAuth(client: AuthClient | null): AuthState {
  const [state, setState] = useState<AuthState>({ user: null, ready: false });

  useEffect(() => {
    if (!client) return;
    const unsubscribe = client.onChange((user) => setState({ user, ready: true }));
    return unsubscribe;
  }, [client]);

  return state;
}
