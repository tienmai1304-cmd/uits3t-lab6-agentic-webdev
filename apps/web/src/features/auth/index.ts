import { firebaseConfig } from '../../lib/env';
import type { AuthClient } from './authClient';
import { createDemoAuthClient } from './demoAuthClient';

let client: AuthClient | null = null;

/** Single shared AuthClient: Firebase when configured, demo otherwise. */
export async function getAuthClient(): Promise<AuthClient> {
  if (client) return client;
  const config = firebaseConfig();
  if (config) {
    const { createFirebaseAuthClient } = await import('../../lib/firebase');
    client = createFirebaseAuthClient(config);
  } else {
    client = createDemoAuthClient();
  }
  return client;
}

export type { AuthClient, AuthUser } from './authClient';
