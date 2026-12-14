import { SignInGate } from '../features/auth/SignInGate';
import { useAuthSession } from '../features/auth/useAuthSession';

export default function Hw1MediaPlatform() {
  const { client, user, ready } = useAuthSession();
  return (
    <section aria-labelledby="hw1-feed">
      <div className="section-head">
        <h2 id="hw1-feed">
          <span className="tag">Evidence feed</span>
        </h2>
        <p>Signed-in members only. Stories, composer and the live feed land here step by step.</p>
      </div>
      <SignInGate client={client} user={user} ready={ready}>
        {({ user: me }) => <p className="muted">Welcome, {me.displayName ?? me.email}.</p>}
      </SignInGate>
    </section>
  );
}
