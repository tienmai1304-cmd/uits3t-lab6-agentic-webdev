import { vi } from 'vitest';
import type { Dossier, Reel } from './schemas';

/** Test helpers only; nothing in the app imports this file. */
export const dossier = (over: Partial<Dossier> = {}): Dossier => ({
  _id: '64b000000000000000000001',
  title: 'Round 12 comparison',
  summary: 'Desk camera next to telemetry.',
  status: 'under-review',
  tags: ['handcam'],
  evidence: [{ id: 'e1', kind: 'handcam', label: 'Desk camera', note: '60 fps.' }],
  petitionGoal: 1000,
  petitionCount: 742,
  authorUid: 'seed',
  createdAt: '2026-12-10T08:00:00.000Z',
  updatedAt: '2026-12-12T09:30:00.000Z',
  ...over,
});

export const reel = (over: Partial<Reel> = {}): Reel => ({
  _id: '64c000000000000000000001',
  title: 'Desk camera spray',
  dossierId: null,
  sources: [{ src: '/pulse/handcam-demo.mp4', type: 'video/mp4' }],
  captionsVtt: 'WEBVTT\n\n00:00.000 --> 00:01.000\n[No sound]\n',
  telemetry: {
    weapon: 'Test rifle',
    samples: [
      [0, 0, 0, 0],
      [100, 0, 2, 1],
      [200, -1, 4, 1],
    ],
  },
  authorUid: 'seed',
  createdAt: '2026-12-11T08:00:00.000Z',
  ...over,
});

interface StubResponse {
  status?: number;
  body?: unknown;
}
type Handler = (init: RequestInit | undefined, url: string) => StubResponse | Promise<StubResponse>;
const noReels: Handler = () => ({ body: { items: [] } });

/** Stubs fetch with "METHOD /path" handlers (query string ignored when matching). */
export function stubFetch(routes: Record<string, Handler>) {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const path = url.split('?')[0];
    const key = `${init?.method ?? 'GET'} ${path}`;
    // Dossier pages also ask for their reels; most tests do not care about them.
    const handler = routes[key] ?? (key === 'GET /api/v2/pulse/reels' ? noReels : undefined);
    if (!handler) return new Response(JSON.stringify({ error: `No stub for ${path}` }), { status: 404 });
    const { status = 200, body = null } = await handler(init, url);
    return new Response(status === 204 ? null : JSON.stringify(body), { status });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}
