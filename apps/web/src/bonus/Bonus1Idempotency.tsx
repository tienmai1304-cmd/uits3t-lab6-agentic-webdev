import { SignInGate } from '../features/auth/SignInGate';
import { useAuthSession } from '../features/auth/useAuthSession';
import { OptimisticFeed } from './idempotency/OptimisticFeed';
import { PetitionDemo } from './idempotency/PetitionDemo';
import '../features/feed/feed.css';
import '../features/media/media.css';
import './idempotency/idempotency.css';

export default function Bonus1Idempotency() {
  const session = useAuthSession();
  return (
    <>
      <section aria-labelledby="how-title">
        <div className="section-head">
          <h2 id="how-title">
            <span className="tag">Try it</span>
          </h2>
          <p>Every post gets one id when you press the button, and keeps it however often it is sent.</p>
        </div>
        <ol className="how-list">
          <li>Turn off your connection, or choose “Offline” in the Network tab of the browser tools.</li>
          <li>Post an image. The card appears at once and says “Pending sync”.</li>
          <li>Go online again. The post is sent by itself, and the feed shows it exactly once.</li>
        </ol>
      </section>

      <section aria-labelledby="queue-title">
        <div className="section-head">
          <h2 id="queue-title">
            <span className="tag">Offline posts</span>
          </h2>
          <p>Posts that cannot be sent stay on this device until you are back online on this page.</p>
        </div>
        <SignInGate {...session} autoOpen={false} prompt="Sign in to post, and to sign the petition below.">
          {(signedIn) => <OptimisticFeed key={signedIn.user.uid} {...signedIn} />}
        </SignInGate>
      </section>

      <section aria-labelledby="petition-demo-title">
        <div className="section-head">
          <h2 id="petition-demo-title">
            <span className="tag">Petition signing</span>
          </h2>
          <p>S3T Pulse uses the same idea: one signature per person, however many requests arrive.</p>
        </div>
        {session.user ? <PetitionDemo /> : <p className="muted">Sign in above to try it.</p>}
      </section>
    </>
  );
}
