import { useEffect, useState } from 'react';
import { LegacyCompare } from '../components/LegacyCompare';
import { getAuthClient, type AuthClient } from '../features/auth';
import { useAuth } from '../features/auth/useAuth';
import { MediaUpload } from '../features/media/MediaUpload';
import '../features/media/media.css';

const STEPS = [
  {
    n: '01',
    title: 'Pre-signed request',
    text: 'Authenticated client sends only { mimeType, size } to POST /api/v2/media/sign. Express validates with Zod and returns a URL that expires in 120 s.',
  },
  {
    n: '02',
    title: 'Direct binary transport',
    text: 'Browser PUTs the file straight to Cloudflare R2 / S3. Content-Type and length are part of the signature, so they cannot be swapped.',
  },
  {
    n: '03',
    title: 'Lightweight metadata',
    text: 'Client POSTs { caption, mediaUrl } JSON to /api/v2/posts. MongoDB stores a CDN pointer, never the bytes.',
  },
] as const;

export default function Ex11PresignedStorage() {
  const [client, setClient] = useState<AuthClient | null>(null);
  const { user } = useAuth(client);
  useEffect(() => {
    void getAuthClient().then(setClient);
  }, []);

  return (
    <>
      <section aria-labelledby="ex11-flow">
        <div className="section-head">
          <h2 id="ex11-flow">
            <span className="tag">Upload flow</span>
          </h2>
          <p>Three hops, and the Express server is never in the binary path.</p>
        </div>
        <ol className="flow">
          {STEPS.map((s, i) => (
            <li key={s.n} className={`flow-step${i === 1 ? ' flow-step--dark' : ''}`}>
              <span className="flow-n mono">{s.n}</span>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="ex11-try">
        <div className="section-head">
          <h2 id="ex11-try">
            <span className="tag">Try it</span>
          </h2>
          <p>
            {user
              ? `Signed in as ${user.displayName ?? user.email}.`
              : 'Sign in on Exercise 0.1 first. Run the API with npm run dev:api; without R2 keys it uses the local dev bucket.'}
          </p>
        </div>
        <MediaUpload
          getToken={async () => (client ? client.getIdToken() : null)}
          username={user?.displayName ?? user?.email ?? 'anonymous'}
        />
      </section>

      <section aria-labelledby="ex11-why">
        <div className="section-head">
          <h2 id="ex11-why">
            <span className="tag">Why not GridFS</span>
          </h2>
          <p>gridfs-stream is abandoned and broken on MongoDB Driver v6.</p>
        </div>
        <LegacyCompare
          legacy={[
            'gridfs-stream: deprecated, incompatible with MongoDB Driver v6',
            'Binaries split into 255KB BSON chunks saturate the connection pool and working-set RAM',
            'Every image download goes through Node and the database: no edge caching, no transforms',
            'Upload bytes buffered in Express memory → easy DoS',
          ]}
          modern={[
            'Presigned PUT to Cloudflare R2 / AWS S3 (or Cloudinary signed params)',
            'Short-lived URL (120 s) bound to Content-Type and size, key chosen by the server',
            'CDN URL cached globally at the edge with immutable cache headers',
            'API stores only { authorUid, caption, mediaUrl } in MongoDB',
          ]}
        />
      </section>
    </>
  );
}
