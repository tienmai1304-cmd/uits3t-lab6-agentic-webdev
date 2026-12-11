import { CodeBlock } from '../components/CodeBlock';
import { useEffect, useState } from 'react';
import { LegacyCompare } from '../components/LegacyCompare';
import { getAuthClient, type AuthClient } from '../features/auth';
import { useAuth } from '../features/auth/useAuth';
import '../features/media/media.css';

interface Probe {
  id: string;
  label: string;
  expect: number;
  run: (token: string | null) => Promise<Response>;
}

const json = (token: string | null, body: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  body: JSON.stringify(body),
});

const PROBES: Probe[] = [
  { id: 'noauth', label: 'Sign without token', expect: 401, run: () => fetch('/api/v2/media/sign', json(null, { mimeType: 'image/png', size: 100 })) },
  { id: 'big', label: 'Sign 6MB file', expect: 400, run: (t) => fetch('/api/v2/media/sign', json(t, { mimeType: 'image/png', size: 6 * 1024 * 1024 })) },
  { id: 'mime', label: 'Sign image/svg+xml', expect: 400, run: (t) => fetch('/api/v2/media/sign', json(t, { mimeType: 'image/svg+xml', size: 100 })) },
  { id: 'ok', label: 'Sign valid PNG', expect: 200, run: (t) => fetch('/api/v2/media/sign', json(t, { mimeType: 'image/png', size: 2048 })) },
  {
    id: 'exe',
    label: 'Avatar: .exe renamed .png',
    expect: 400,
    run: (t) => {
      const fd = new FormData();
      fd.append('avatar', new File([new TextEncoder().encode('MZ\u0090 fake exe')], 'evil.png', { type: 'image/png' }));
      return fetch('/api/v2/avatar', { method: 'POST', body: fd, headers: t ? { Authorization: `Bearer ${t}` } : {} });
    },
  },
  { id: 'feed', label: 'GET latest posts', expect: 200, run: () => fetch('/api/v2/posts?limit=5') },
];

interface Result {
  status: number | 'offline';
  body: string;
}

export default function Ex12SigningApi() {
  const [client, setClient] = useState<AuthClient | null>(null);
  const { user } = useAuth(client);
  const [results, setResults] = useState<Record<string, Result>>({});
  useEffect(() => {
    void getAuthClient().then(setClient);
  }, []);

  async function run(p: Probe) {
    const token = client ? await client.getIdToken() : null;
    try {
      const res = await p.run(token);
      const text = await res.text();
      setResults((r) => ({ ...r, [p.id]: { status: res.status, body: text.slice(0, 400) } }));
    } catch {
      setResults((r) => ({ ...r, [p.id]: { status: 'offline', body: 'API not reachable — run npm run dev:api' } }));
    }
  }

  return (
    <>
      <section aria-labelledby="ex12-play">
        <div className="section-head">
          <h2 id="ex12-play">
            <span className="tag">API playground</span>
          </h2>
          <p>
            Fires real requests at the Express 5 API. {user ? 'Using your bearer token.' : 'Sign in on Exercise 0.1 to send a token.'}
          </p>
        </div>
        <ul className="probe-list">
          {PROBES.map((p) => {
            const r = results[p.id];
            const pass = r && r.status === p.expect;
            return (
              <li key={p.id} className="card probe">
                <div className="probe-head">
                  <h3>{p.label}</h3>
                  <span className="mono muted">expect {p.expect}</span>
                </div>
                <button type="button" className="btn btn--small" onClick={() => void run(p)}>
                  Send request
                </button>
                {r ? (
                  <div aria-live="polite">
                    <p>
                      <span className={`badge ${pass ? 'badge--ok' : 'badge--bad'}`}>
                        {pass ? 'PASS' : 'CHECK'} · {String(r.status)}
                      </span>
                    </p>
                    <CodeBlock label="Response body">{r.body}</CodeBlock>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="ex12-audit">
        <div className="section-head">
          <h2 id="ex12-audit">
            <span className="tag">Hardening</span>
          </h2>
          <p>Backend hygiene and upload guardrails implemented in apps/api.</p>
        </div>
        <LegacyCompare
          legacy={[
            'Mongoose 5 error-first callbacks + useNewUrlParser / useUnifiedTopology flags',
            'Manual try/catch in every route, unhandled promise rejections',
            'Multer < 2.3.0 vulnerable to multipart DoS (GHSA-qvfw-j98x-7q72)',
            'Trusting file.mimetype from the client',
            'Unlimited uploads buffered into server RAM',
          ]}
          modern={[
            'await mongoose.connect(uri) — no legacy flags, async/await everywhere',
            'Express 5 forwards async rejections to errorHandler (Zod → 400)',
            'multer@2.5 with limits { fileSize: 5MB, files: 1 } + sync fileFilter',
            'Magic-byte sniffing (FF D8 FF / 89 50 4E 47 / RIFF…WEBP)',
            'Presigned URLs: expiresIn 120 s, Content-Type bound, server-chosen key',
          ]}
        />
      </section>
    </>
  );
}
