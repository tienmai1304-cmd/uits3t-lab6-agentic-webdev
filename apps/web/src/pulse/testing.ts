import { vi } from 'vitest';
import type { Dossier } from './schemas';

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

type Handler = (init: RequestInit | undefined, url: string) => { status?: number; body?: unknown } | Promise<{ status?: number; body?: unknown }>;

/** Stubs fetch with "METHOD /path" handlers (query string ignored when matching). */
export function stubFetch(routes: Record<string, Handler>) {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const path = url.split('?')[0];
    const handler = routes[`${init?.method ?? 'GET'} ${path}`];
    if (!handler) return new Response(JSON.stringify({ error: `No stub for ${path}` }), { status: 404 });
    const { status = 200, body = null } = await handler(init, url);
    return new Response(status === 204 ? null : JSON.stringify(body), { status });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}
