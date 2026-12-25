import { describe, expect, it, vi } from 'vitest';
import { upsertComment } from './comment.ts';
import { MARKER } from './render.ts';

const BOT = { login: 'github-actions[bot]' };
const target = { token: 't', repository: 'o/r', pullRequest: 7 };
const body = `${MARKER}\nnew`;

/** Answers GET with the given pages and records every request. */
function github(pages: object[][]) {
  const requests: string[] = [];
  const fetchFn = vi.fn(async (url: string, init: RequestInit) => {
    requests.push(`${init.method} ${url.replace('https://api.github.com/repos/o/r/', '')}`);
    if (init.method !== 'GET') return Response.json({ id: 1 });
    return Response.json(pages[Number(new URL(url).searchParams.get('page')) - 1] ?? []);
  });
  return { requests, fetchFn: fetchFn as unknown as typeof fetch };
}

describe('upsertComment', () => {
  it('creates the first comment', async () => {
    const { requests, fetchFn } = github([[{ id: 1, body: 'hello', user: { login: 'a' } }]]);
    expect(await upsertComment(target, body, fetchFn)).toBe('created');
    expect(requests).toEqual(['GET issues/7/comments?per_page=100&page=1', 'POST issues/7/comments']);
  });

  it('replaces its own comment, also when it is on the second page', async () => {
    const others = Array.from({ length: 100 }, (_, i) => ({ id: i, body: 'x', user: null }));
    const { requests, fetchFn } = github([others, [{ id: 555, body: `${MARKER}\nold`, user: BOT }]]);
    expect(await upsertComment(target, body, fetchFn)).toBe('updated');
    expect(requests.at(-1)).toBe('PATCH issues/comments/555');
  });

  it('never touches a comment of somebody else, even one with the marker', async () => {
    const { requests, fetchFn } = github([[{ id: 9, body: `${MARKER}\nfake`, user: { login: 'someone' } }]]);
    expect(await upsertComment(target, body, fetchFn)).toBe('created');
    expect(requests.at(-1)).toBe('POST issues/7/comments');
  });

  it('fails with the status when GitHub refuses', async () => {
    const refuse = (async () => new Response('secret details', { status: 403 })) as unknown as typeof fetch;
    await expect(upsertComment(target, body, refuse)).rejects.toThrow(/^GitHub answered GET with HTTP 403$/);
  });
});
