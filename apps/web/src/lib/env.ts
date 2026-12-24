import { z } from 'zod';

/**
 * Client env contract. Only VITE_* variables reach the bundle, so nothing here
 * may ever be a server secret (storage secret keys live in apps/api only).
 * Every value is optional: when a group is missing the app runs in demo mode.
 * An empty value (`VITE_FIREBASE_API_KEY=`) counts as missing, see `withoutBlanks`.
 */
const EnvSchema = z.object({
  VITE_FIREBASE_API_KEY: z.string().min(1).optional(),
  VITE_FIREBASE_AUTH_DOMAIN: z.string().min(1).optional(),
  VITE_FIREBASE_PROJECT_ID: z.string().min(1).optional(),
  VITE_FIREBASE_APP_ID: z.string().min(1).optional(),
  VITE_PUSHER_KEY: z.string().min(1).optional(),
  VITE_PUSHER_CLUSTER: z.string().min(1).optional(),
  /** Sentry DSNs are public ingest URLs, not secrets; empty → observability is a no-op. */
  VITE_SENTRY_DSN: z.url().optional(),
  VITE_SENTRY_TRACES_SAMPLE_RATE: z.coerce.number().min(0).max(1).optional(),
});

export type ClientEnv = z.infer<typeof EnvSchema>;

/** Drops blank strings, so a half-filled .env means demo mode instead of a blank page. */
export function withoutBlanks(source: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(source).filter(([, v]) => !(typeof v === 'string' && v.trim() === '')));
}

export const env: ClientEnv = EnvSchema.parse(withoutBlanks(import.meta.env));

export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
}

/** Returns a complete Firebase config or null (→ demo auth adapter). */
export function firebaseConfig(e: ClientEnv = env): FirebaseWebConfig | null {
  const { VITE_FIREBASE_API_KEY, VITE_FIREBASE_AUTH_DOMAIN, VITE_FIREBASE_PROJECT_ID, VITE_FIREBASE_APP_ID } = e;
  if (!VITE_FIREBASE_API_KEY || !VITE_FIREBASE_AUTH_DOMAIN || !VITE_FIREBASE_PROJECT_ID || !VITE_FIREBASE_APP_ID) {
    return null;
  }
  return {
    apiKey: VITE_FIREBASE_API_KEY,
    authDomain: VITE_FIREBASE_AUTH_DOMAIN,
    projectId: VITE_FIREBASE_PROJECT_ID,
    appId: VITE_FIREBASE_APP_ID,
  };
}
