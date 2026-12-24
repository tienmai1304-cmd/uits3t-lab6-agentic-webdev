import { SignInGate } from '../features/auth/SignInGate';
import { useAuthSession } from '../features/auth/useAuthSession';
import { ModerationDesk } from './moderation/ModerationDesk';
import './moderation/moderation.css';

const STORES = [
  { store: 'PostgreSQL', data: ['Roles, and who has them', 'Moderation log'], why: 'Foreign keys keep roles consistent, and the database itself refuses to change or delete a log entry.' },
  { store: 'MongoDB', data: ['Posts and their reactions', 'Dossiers, signatures and reels'], why: 'A post is read as one document, and new or hidden posts are streamed to open pages.' },
  { store: 'Redis', data: ['Upload counters'], why: 'Two small counters per person that expire by themselves: 20 uploads per minute.' },
  { store: 'Object storage', data: ['Images and videos'], why: 'Files go there straight from the browser. The databases only keep their address.' },
] as const;

export default function Bonus2Polyglot() {
  const session = useAuthSession();
  return (
    <>
      <section aria-labelledby="stores-title">
        <div className="section-head">
          <h2 id="stores-title">
            <span className="tag">Where data lives</span>
          </h2>
          <p>Each kind of data is in the store that fits it.</p>
        </div>
        <table className="mod-table" aria-labelledby="stores-title">
          <thead>
            <tr>
              <th scope="col">Store</th>
              <th scope="col">What it keeps, and why</th>
            </tr>
          </thead>
          <tbody>
            {STORES.map(({ store, data, why }) => (
              <tr key={store}>
                <th scope="row">{store}</th>
                <td>
                  <strong>{data.join('. ')}.</strong> {why}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section aria-labelledby="desk-title">
        <div className="section-head">
          <h2 id="desk-title">
            <span className="tag">Moderation</span>
          </h2>
          <p>Moderators hide posts and restore them. The log entry is written first, then the post changes.</p>
        </div>
        <SignInGate {...session} autoOpen={false} prompt="Sign in to moderate posts and read the log.">
          {(signedIn) => <ModerationDesk key={signedIn.user.uid} {...signedIn} />}
        </SignInGate>
      </section>
    </>
  );
}
