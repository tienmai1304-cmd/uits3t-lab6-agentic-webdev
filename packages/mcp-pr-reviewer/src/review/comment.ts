import { z } from 'zod';
import { MARKER } from './render.ts';

const Comments = z.array(z.object({ id: z.number(), body: z.string().nullish(), user: z.object({ login: z.string() }).nullish() }));
/** Who the GITHUB_TOKEN of a workflow writes as. Somebody else could copy the marker. */
const AUTHOR = 'github-actions[bot]';

export interface CommentTarget {
  token: string;
  /** owner/name */
  repository: string;
  pullRequest: number;
  apiUrl?: string;
}

/** One comment per pull request: the first run creates it, later runs replace its text. Uses no other GitHub API. */
export async function upsertComment(target: CommentTarget, body: string, fetchFn: typeof fetch = fetch): Promise<'created' | 'updated'> {
  const issues = `${target.apiUrl ?? 'https://api.github.com'}/repos/${target.repository}/issues`;
  async function github(url: string, method = 'GET', payload?: object): Promise<unknown> {
    const res = await fetchFn(url, {
      method,
      headers: { Authorization: `Bearer ${target.token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
      signal: AbortSignal.timeout(30_000),
      ...(payload ? { body: JSON.stringify(payload) } : {}),
    });
    if (!res.ok) throw new Error(`GitHub answered ${method} with HTTP ${res.status}`);
    return res.json();
  }

  for (let page = 1; ; page += 1) {
    const comments = Comments.parse(await github(`${issues}/${target.pullRequest}/comments?per_page=100&page=${page}`));
    const mine = comments.find((c) => c.user?.login === AUTHOR && c.body?.startsWith(MARKER));
    if (mine) {
      await github(`${issues}/comments/${mine.id}`, 'PATCH', { body });
      return 'updated';
    }
    if (comments.length < 100) break;
  }
  await github(`${issues}/${target.pullRequest}/comments`, 'POST', { body });
  return 'created';
}
