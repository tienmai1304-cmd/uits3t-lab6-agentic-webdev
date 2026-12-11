import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut as fbSignOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import type { AuthClient, AuthUser } from '../features/auth/authClient';
import type { FirebaseWebConfig } from './env';

const toAuthUser = (u: User): AuthUser => ({ uid: u.uid, email: u.email ?? '', displayName: u.displayName });

/**
 * Firebase v10+ modular SDK: tree-shakeable function imports instead of the
 * removed v8 namespaced `firebase.auth()` API.
 */
export function createFirebaseAuthClient(config: FirebaseWebConfig): AuthClient {
  const app: FirebaseApp = initializeApp(config);
  const auth = getAuth(app);
  return {
    mode: 'firebase',
    onChange: (listener) => onAuthStateChanged(auth, (u) => listener(u ? toAuthUser(u) : null)),
    async signIn(email, password) {
      const cred = await signInWithEmailAndPassword(auth, email, password);
      return toAuthUser(cred.user);
    },
    async register(email, password, username) {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(cred.user, { displayName: username });
      return { ...toAuthUser(cred.user), displayName: username };
    },
    signOut: () => fbSignOut(auth),
    getIdToken: async () => (auth.currentUser ? auth.currentUser.getIdToken() : null),
  };
}
