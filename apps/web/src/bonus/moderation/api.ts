import { z } from 'zod';
import { ApiError } from '../../lib/http';
import { PostSchema } from '../../types/post';

const BASE = '/api/v2/moderation';

const AccessSchema = z.object({ configured: z.boolean(), roles: z.array(z.string()), canModerate: z.boolean(), demoRoles: z.boolean() });
export type Access = z.infer<typeof AccessSchema>;

const ModeratedPostSchema = PostSchema.extend({ hidden: z.boolean() });
export type ModeratedPost = z.infer<typeof ModeratedPostSchema>;
const PostPageSchema = z.object({ items: z.array(ModeratedPostSchema), nextCursor: z.string().min(1).nullable() });
export type ModeratedPage = z.infer<typeof PostPageSchema>;

const LogSchema = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      actorUid: z.string(),
      action: z.enum(['post_hide', 'post_restore', 'post_change_failed']),
      targetId: z.string(),
      reason: z.string(),
      actionTimestamp: z.iso.datetime(),
    }),
  ),
});
export type LogEntry = z.infer<typeof LogSchema>['items'][number];

/** The same limits as the API, so most mistakes are explained before anything is sent. */
export const ReasonSchema = z.string().trim().min(3, 'Give a reason of at least 3 characters.').max(280, 'Keep the reason under 280 characters.');

const ErrorBody = z.object({ error: z.string() });

async function call(token: string, path: string, init: { method?: 'GET' | 'PUT'; body?: unknown; signal?: AbortSignal | undefined } = {}): Promise<unknown> {
  const { method = 'GET', body, signal } = init;
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      ...(signal ? { signal } : {}),
    });
  } catch (err) {
    if (signal?.aborted) throw err;
    throw new ApiError(0, 'The server did not answer. Check your connection and try again.');
  }
  const payload: unknown = res.status === 204 ? null : await res.json().catch(() => null);
  if (res.ok) return payload;
  const parsed = ErrorBody.safeParse(payload);
  throw new ApiError(res.status, parsed.success ? parsed.data.error : `The server answered with HTTP ${res.status}.`);
}

function parse<T>(schema: z.ZodType<T>, payload: unknown): T {
  const parsed = schema.safeParse(payload);
  if (!parsed.success) throw new Error('The server sent an answer this page does not understand.');
  return parsed.data;
}

export const fetchAccess = async (token: string, signal?: AbortSignal) => parse(AccessSchema, await call(token, '/me', { signal }));

/** Exists only while the API keeps everything in memory. */
export const takeDemoRole = async (token: string) => void (await call(token, '/demo-role', { method: 'PUT' }));

export const fetchPosts = async (token: string, cursor: string | null, signal?: AbortSignal) =>
  parse(PostPageSchema, await call(token, `/posts${cursor ? `?${new URLSearchParams({ cursor })}` : ''}`, { signal }));

export const fetchLog = async (token: string, signal?: AbortSignal) => parse(LogSchema, await call(token, '/log', { signal })).items;

export const setVisibility = async (token: string, id: string, hidden: boolean, reason: string) =>
  parse(ModeratedPostSchema, await call(token, `/posts/${encodeURIComponent(id)}/visibility`, { method: 'PUT', body: { hidden, reason } }));
