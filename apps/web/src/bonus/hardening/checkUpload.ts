import { z } from 'zod';
import { MAX_BYTES } from '../../features/media/mediaApi';

export type CheckResult =
  | { kind: 'accepted'; detected: string; bytes: number }
  /** The API's own reason, e.g. "GIF images are not allowed. Use JPEG, PNG or WebP." */
  | { kind: 'refused'; reason: string }
  | { kind: 'too-large'; bytes: number }
  | { kind: 'signed-out' }
  | { kind: 'unreachable' };

const Accepted = z.object({ detected: z.string(), bytes: z.number() });
const Refused = z.object({ error: z.string() });

/** Sends one file to POST /api/v2/avatar, which reads its bytes and stores nothing. */
export async function checkUpload(token: string | null, file: File): Promise<CheckResult> {
  if (!token) return { kind: 'signed-out' };
  // Checked here first: the API stops reading at the limit, and a cut connection has no message.
  if (file.size > MAX_BYTES) return { kind: 'too-large', bytes: file.size };
  const body = new FormData();
  body.append('avatar', file);
  try {
    const res = await fetch('/api/v2/avatar', { method: 'POST', body, headers: { Authorization: `Bearer ${token}` } });
    if (res.status === 401) return { kind: 'signed-out' };
    if (res.status === 413) return { kind: 'too-large', bytes: file.size };
    const json: unknown = await res.json();
    if (res.ok) return { kind: 'accepted', ...Accepted.parse(json) };
    // 5xx comes from a proxy without an API behind it, or from a broken API.
    return res.status < 500 ? { kind: 'refused', reason: Refused.parse(json).error } : { kind: 'unreachable' };
  } catch {
    // No connection, or an answer that is not from our API (such as an HTML page of the host).
    return { kind: 'unreachable' };
  }
}

const megabytes = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;

export function describeCheck(result: CheckResult): string {
  switch (result.kind) {
    case 'accepted':
      return `Accepted: the content is ${result.detected} (${result.bytes.toLocaleString('en')} bytes). It was not stored.`;
    case 'refused':
      return `Refused: ${result.reason}`;
    case 'too-large':
      return `Too large: this file has ${megabytes(result.bytes)}, the limit is ${MAX_BYTES / 1024 / 1024} MB.`;
    case 'signed-out':
      return 'You are not signed in, or your session has ended. Sign in again, then check the file once more.';
    case 'unreachable':
      return 'The API is not reachable. Wait a moment and try again. On your own machine, start it with "npm run dev:api".';
  }
}
