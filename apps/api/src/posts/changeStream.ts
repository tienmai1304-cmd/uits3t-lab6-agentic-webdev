import mongoose from 'mongoose';
import { z } from 'zod';
import { POST_CREATED, POST_HIDDEN, POSTS_CHANNEL, publishSafely, type RealtimePublisher } from '../realtime/publisher.js';
import { PostModel } from './model.js';
import { toDTO, type LeanPost } from './repository.js';

/** Minimal change-stream surface, so tests can drive it without a database. */
export interface PostFeed {
  on(event: 'change', listener: (change: unknown) => void): unknown;
  on(event: 'resumeTokenChanged', listener: () => void): unknown;
  on(event: 'error', listener: (err: Error) => void): unknown;
  close(): Promise<unknown>;
}

/** Where the last handled event is remembered, so a restart continues after it. */
export interface TokenStore {
  load(): Promise<unknown>;
  save(token: unknown): Promise<void>;
  clear(): Promise<void>;
}

const Id = z.unknown().transform(String);
const PostChange = z.discriminatedUnion('operationType', [
  z.object({ operationType: z.literal('insert'), _id: z.unknown(), fullDocument: z.custom<LeanPost>((v) => typeof v === 'object' && v !== null) }),
  z.object({
    operationType: z.literal('update'),
    _id: z.unknown(),
    documentKey: z.object({ _id: Id }),
    // Read when the event is delivered (updateLookup); missing when the post is gone by then.
    fullDocument: z.object({ hidden: z.boolean().nullish() }).nullish(),
  }),
]);

/** Inserts, and updates that hide a post. Likes and edits do not wake anybody up. */
export const openPostFeed = (resumeAfter: unknown): PostFeed =>
  PostModel.watch(
    [{ $match: { $or: [{ operationType: 'insert' }, { operationType: 'update', 'updateDescription.updatedFields.hidden': true }] } }],
    { fullDocument: 'updateLookup', ...(resumeAfter ? { resumeAfter } : {}) },
  ) as unknown as PostFeed;

const TOKEN_ID = 'posts';
/** The resume token lives beside the data it belongs to. */
export function createMongoTokenStore(): TokenStore {
  const tokens = () => mongoose.connection.collection<{ _id: string; token: unknown; savedAt: Date }>('change_stream_tokens');
  return {
    load: async () => (await tokens().findOne({ _id: TOKEN_ID }))?.token ?? null,
    save: async (token) => {
      await tokens().updateOne({ _id: TOKEN_ID }, { $set: { token, savedAt: new Date() } }, { upsert: true });
    },
    clear: async () => {
      await tokens().deleteOne({ _id: TOKEN_ID });
    },
  };
}

/**
 * The saved place cannot be used: InvalidResumeToken, ChangeStreamHistoryLost (no longer in the oplog),
 * and what a damaged token gives (FailedToParse, "does not contain version").
 */
const LOST_PLACE = new Set<unknown>([260, 286, 9, 50796]);

export interface PostBroadcast {
  /** While true, the routes must not publish the same events themselves. */
  active(): boolean;
  close(): Promise<void>;
}

/**
 * MongoDB change stream → Pusher, for posts written by any process. Events are handled one at a
 * time, and the token is saved after publishing: a crash repeats an event, never skips one.
 * Browsers ignore a post they already have. Until the stream is open, and once it dies,
 * active() is false and the routes publish.
 */
export async function broadcastPostChanges(
  publisher: RealtimePublisher,
  tokens: TokenStore = createMongoTokenStore(),
  open: (resumeAfter: unknown) => PostFeed = openPostFeed,
): Promise<PostBroadcast> {
  let feed: PostFeed;
  let active = false;
  let closed = false;
  let work = Promise.resolve();

  async function handle(raw: unknown) {
    const parsed = PostChange.safeParse(raw);
    if (!parsed.success) return;
    const change = parsed.data;
    if (change.operationType === 'insert') await publishSafely(publisher, POSTS_CHANNEL, POST_CREATED, toDTO(change.fullDocument));
    // Restored again since: nobody needs to remove it.
    else if (change.fullDocument?.hidden !== false) await publishSafely(publisher, POSTS_CHANNEL, POST_HIDDEN, { _id: change.documentKey._id });
    await tokens.save(change._id);
  }

  function start(resumeAfter: unknown) {
    const current = open(resumeAfter);
    feed = current;
    const opened = () => {
      if (feed === current && !closed) active = true;
    };
    current.on('resumeTokenChanged', opened);
    current.on('change', (change) => {
      opened();
      work = work.then(() => handle(change)).catch((err: unknown) => console.error(`[api] post change not recorded: ${(err as Error).message}`));
    });
    current.on('error', (err) => {
      if (feed !== current || closed) return;
      active = false;
      if (resumeAfter && LOST_PLACE.has((err as { code?: unknown }).code)) void restart(current, err);
      else stopped(err);
    });
  }

  const stopped = (err: unknown) => console.error(`[api] post change stream stopped, the routes publish instead: ${(err as Error).message}`);

  /** Once only: the new stream has no token, so the same error cannot bring us back here. */
  async function restart(old: PostFeed, reason: Error) {
    console.error(`[api] post change stream lost its place and starts from now: ${reason.message}`);
    try {
      await old.close();
      await tokens.clear();
      if (!closed) start(null);
    } catch (err) {
      stopped(err);
    }
  }

  start(await tokens.load());
  return {
    active: () => active,
    async close() {
      closed = true;
      active = false;
      await feed.close();
      await work;
    },
  };
}
