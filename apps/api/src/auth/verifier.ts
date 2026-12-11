export interface VerifiedUser {
  uid: string;
  email?: string;
}

/** Verifies a bearer ID token. Throws on invalid/expired tokens. */
export type TokenVerifier = (token: string) => Promise<VerifiedUser>;

/** Firebase Admin verifier (modular firebase-admin/app + firebase-admin/auth). */
export async function createFirebaseVerifier(projectId: string): Promise<TokenVerifier> {
  const { initializeApp, getApps, applicationDefault } = await import('firebase-admin/app');
  const { getAuth } = await import('firebase-admin/auth');
  const app = getApps()[0] ?? initializeApp({ credential: applicationDefault(), projectId });
  const auth = getAuth(app);
  return async (token) => {
    const decoded = await auth.verifyIdToken(token, true);
    return { uid: decoded.uid, ...(decoded.email ? { email: decoded.email } : {}) };
  };
}

/**
 * Accepts the web demo adapter's "demo-token.<uid>" tokens. Enabled only when
 * ALLOW_DEMO_AUTH=true so the lab runs without a Firebase project.
 */
export const demoVerifier: TokenVerifier = async (token) => {
  const match = /^demo-token\.(demo-[0-9a-f-]{36})$/.exec(token);
  if (!match?.[1]) throw new Error('Invalid demo token');
  return { uid: match[1] };
};

/** Tries each verifier in order; the first success wins. */
export function chainVerifiers(...verifiers: TokenVerifier[]): TokenVerifier {
  return async (token) => {
    let last: unknown = new Error('No verifier configured');
    for (const v of verifiers) {
      try {
        return await v(token);
      } catch (err) {
        last = err;
      }
    }
    throw last;
  };
}
