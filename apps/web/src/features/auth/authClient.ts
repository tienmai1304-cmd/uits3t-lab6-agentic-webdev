/** Minimal auth surface shared by the Firebase and demo adapters. */
export interface AuthUser {
  uid: string;
  email: string;
  displayName: string | null;
}

export interface AuthClient {
  readonly mode: 'firebase' | 'demo';
  /** Subscribe to auth state. Returns an unsubscribe function. */
  onChange(listener: (user: AuthUser | null) => void): () => void;
  signIn(email: string, password: string): Promise<AuthUser>;
  register(email: string, password: string, username: string): Promise<AuthUser>;
  signOut(): Promise<void>;
  getIdToken(): Promise<string | null>;
}
