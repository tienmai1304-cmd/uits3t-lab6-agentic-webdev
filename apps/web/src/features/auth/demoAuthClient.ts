import type { AuthClient, AuthUser } from './authClient';

/**
 * In-memory auth used when Firebase env vars are missing, so the exercise is
 * runnable without credentials. Same contract as the Firebase adapter.
 */
export function createDemoAuthClient(): AuthClient {
  let current: AuthUser | null = null;
  const users = new Map<string, { password: string; user: AuthUser }>();
  const listeners = new Set<(u: AuthUser | null) => void>();
  const emit = () => listeners.forEach((l) => l(current));

  return {
    mode: 'demo',
    onChange(listener) {
      listeners.add(listener);
      queueMicrotask(() => listener(current));
      return () => {
        listeners.delete(listener);
      };
    },
    async signIn(email, password) {
      const entry = users.get(email);
      if (!entry || entry.password !== password) throw new Error('Invalid email or password');
      current = entry.user;
      emit();
      return entry.user;
    },
    async register(email, password, username) {
      if (users.has(email)) throw new Error('Email already registered');
      const user: AuthUser = { uid: `demo-${crypto.randomUUID()}`, email, displayName: username };
      users.set(email, { password, user });
      current = user;
      emit();
      return user;
    },
    async signOut() {
      current = null;
      emit();
    },
    getIdToken: async () => (current ? `demo-token.${current.uid}` : null),
  };
}
