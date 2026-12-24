import type { AuthUser } from './authClient';

/** Public handle sent with each post (the API caps it at 40 characters). */
export function handleOf(user: AuthUser): string {
  return (user.displayName || user.email.split('@')[0] || 'member').slice(0, 40);
}
