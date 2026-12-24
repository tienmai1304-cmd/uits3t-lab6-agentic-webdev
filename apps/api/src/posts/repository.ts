import mongoose from 'mongoose';
import { z } from 'zod';
import { isDuplicateKey } from '../db/duplicateKey.js';
import { HttpError } from '../http/errors.js';
import { compareFeedOrder, encodeCursor, isAfterCursor, type FeedCursor } from './cursor.js';
import { PostModel } from './model.js';

export interface PostDTO {
  _id: string;
  authorUid: string;
  username: string;
  caption: string;
  mediaUrl: string;
  createdAt: string;
  likedBy: string[];
  verifiedBy: string[];
  /** Lets the author's own tab recognise its post. Missing on posts from older clients. */
  clientRequestId?: string;
}

/** What a moderator sees. `hidden` never appears in a public answer. */
export type ModeratedPost = PostDTO & { hidden: boolean };

export type Reaction = 'like' | 'verify';
const REACTION_FIELD = { like: 'likedBy', verify: 'verifiedBy' } as const;

export interface PostPage<T = PostDTO> {
  items: T[];
  /** Pass back as ?cursor= to get the next page; null on the last page. */
  nextCursor: string | null;
}

export const CreatePostSchema = z.object({
  username: z.string().trim().min(1).max(40),
  caption: z.string().trim().min(1).max(280),
  mediaUrl: z.url(),
  /** Optional: clients from before Bonus A1 do not send it. */
  clientRequestId: z.uuid().optional(),
});
export type CreatePostInput = z.infer<typeof CreatePostSchema>;
export type NewPost = Omit<CreatePostInput, 'clientRequestId'>;

export type CreateOutcome =
  | { kind: 'created'; post: PostDTO }
  /** The same author repeated the request: the first post, whatever the repeat contained. */
  | { kind: 'repeated'; post: PostDTO }
  /** Another author used this id. Carries no post, so nobody else's data can leak. */
  | { kind: 'conflict' };

export interface ListOptions {
  limit: number;
  cursor?: FeedCursor | undefined;
}

export interface PostRepository {
  readonly kind: 'mongo' | 'memory';
  /** Hidden posts are left out here, in get() and in setReaction(). */
  list(options: ListOptions): Promise<PostPage>;
  /** null when no visible post has this id (including ids that are not valid ObjectIds). */
  get(id: string): Promise<PostDTO | null>;
  create(authorUid: string, input: NewPost): Promise<PostDTO>;
  /** Stores at most one post per clientRequestId, also when the same request arrives several times at once. */
  createOnce(authorUid: string, input: NewPost, clientRequestId: string): Promise<CreateOutcome>;
  /** Idempotent set (not toggle): adds or removes `uid` for the reaction. null when the post does not exist. */
  setReaction(id: string, reaction: Reaction, uid: string, on: boolean): Promise<PostDTO | null>;
  /** For moderators only: hidden posts included. */
  listAll(options: ListOptions): Promise<PostPage<ModeratedPost>>;
  getAny(id: string): Promise<ModeratedPost | null>;
  setHidden(id: string, hidden: boolean): Promise<ModeratedPost | null>;
}

/** Fetch limit + 1 rows: the extra row only tells us whether a next page exists. */
function toPage<T extends PostDTO>(rows: T[], limit: number): PostPage<T> {
  const items = rows.slice(0, limit);
  const last = items[items.length - 1];
  return { items, nextCursor: rows.length > limit && last ? encodeCursor(last) : null };
}

export interface LeanPost {
  _id: unknown;
  authorUid: string;
  username: string;
  caption: string;
  mediaUrl: string;
  createdAt: Date | string;
  likedBy?: string[] | null | undefined;
  verifiedBy?: string[] | null | undefined;
  clientRequestId?: string | null | undefined;
  hidden?: boolean | null | undefined;
}

/** The public shape: internal fields such as `hidden` stay out. */
export function toDTO(d: LeanPost): PostDTO {
  return {
    _id: String(d._id),
    authorUid: d.authorUid,
    username: d.username,
    caption: d.caption,
    mediaUrl: d.mediaUrl,
    createdAt: new Date(d.createdAt).toISOString(),
    likedBy: [...(d.likedBy ?? [])],
    verifiedBy: [...(d.verifiedBy ?? [])],
    ...(d.clientRequestId ? { clientRequestId: d.clientRequestId } : {}),
  };
}

const toModerated = (d: LeanPost): ModeratedPost => ({ ...toDTO(d), hidden: d.hidden === true });
const VISIBLE = { hidden: { $ne: true } };

/** Posts strictly after the cursor. */
function afterCursor(cursor: FeedCursor | undefined) {
  if (!cursor) return {};
  if (!mongoose.isValidObjectId(cursor.id)) throw new HttpError(400, 'Invalid cursor');
  const t = new Date(cursor.t);
  const id = new mongoose.Types.ObjectId(cursor.id);
  return { $or: [{ createdAt: { $lt: t } }, { createdAt: t, _id: { $lt: id } }] };
}

export function createMongoRepository(): PostRepository {
  const newest = (filter: object, limit: number) => PostModel.find(filter).sort({ createdAt: -1, _id: -1 }).limit(limit + 1).lean();
  return {
    kind: 'mongo',
    async list({ limit, cursor }) {
      return toPage((await newest({ ...afterCursor(cursor), ...VISIBLE }, limit)).map(toDTO), limit);
    },
    async listAll({ limit, cursor }) {
      return toPage((await newest(afterCursor(cursor), limit)).map(toModerated), limit);
    },
    async get(id) {
      if (!mongoose.isValidObjectId(id)) return null;
      const doc = await PostModel.findOne({ _id: id, ...VISIBLE }).lean();
      return doc ? toDTO(doc) : null;
    },
    async getAny(id) {
      if (!mongoose.isValidObjectId(id)) return null;
      const doc = await PostModel.findById(id).lean();
      return doc ? toModerated(doc) : null;
    },
    async setHidden(id, hidden) {
      if (!mongoose.isValidObjectId(id)) return null;
      // Not an edit by the author: updatedAt stays as it is.
      const doc = await PostModel.findByIdAndUpdate(id, { $set: { hidden } }, { returnDocument: 'after', timestamps: false }).lean();
      return doc ? toModerated(doc) : null;
    },
    async create(authorUid, input) {
      const doc = await PostModel.create({ ...input, authorUid });
      return toDTO(doc.toObject());
    },
    // Insert first and let the unique index decide. "Find, then insert" lets two requests both find nothing.
    async createOnce(authorUid, input, clientRequestId) {
      try {
        const doc = await PostModel.create({ ...input, authorUid, clientRequestId });
        return { kind: 'created', post: toDTO(doc.toObject()) };
      } catch (err) {
        if (!isDuplicateKey(err)) throw err;
        const existing = await PostModel.findOne({ clientRequestId }).lean();
        if (!existing) throw err;
        return existing.authorUid === authorUid ? { kind: 'repeated', post: toDTO(existing) } : { kind: 'conflict' };
      }
    },
    async setReaction(id, reaction, uid, on) {
      if (!mongoose.isValidObjectId(id)) return null;
      const field = REACTION_FIELD[reaction];
      const update = on ? { $addToSet: { [field]: uid } } : { $pull: { [field]: uid } };
      const doc = await PostModel.findOneAndUpdate({ _id: id, ...VISIBLE }, update, { returnDocument: 'after' }).lean();
      return doc ? toDTO(doc) : null;
    },
  };
}

/** Used when MONGODB_URI is not set (lab demo, unit tests). Same ordering and cursor rules as Mongo. */
export function createMemoryRepository(options: { now?: () => Date } = {}): PostRepository {
  const now = options.now ?? (() => new Date());
  const items: PostDTO[] = [];
  const hiddenIds = new Set<string>();
  const visible = (p: PostDTO) => !hiddenIds.has(p._id);
  const moderated = (p: PostDTO): ModeratedPost => ({ ...toDTO(p), hidden: !visible(p) });
  const page = <T extends PostDTO>(source: T[], { limit, cursor }: ListOptions) => {
    const sorted = [...source].sort(compareFeedOrder);
    return toPage((cursor ? sorted.filter((p) => isAfterCursor(p, cursor)) : sorted).slice(0, limit + 1), limit);
  };
  const insert = (authorUid: string, input: NewPost, clientRequestId?: string): PostDTO => {
    const post: PostDTO = {
      _id: crypto.randomUUID(),
      authorUid,
      ...input,
      createdAt: now().toISOString(),
      likedBy: [],
      verifiedBy: [],
      ...(clientRequestId ? { clientRequestId } : {}),
    };
    items.push(post);
    return post;
  };
  return {
    kind: 'memory',
    async list(options) {
      return page(items.filter(visible), options);
    },
    async listAll(options) {
      return page(items.map(moderated), options);
    },
    async get(id) {
      return items.find((p) => p._id === id && visible(p)) ?? null;
    },
    async getAny(id) {
      const post = items.find((p) => p._id === id);
      return post ? moderated(post) : null;
    },
    async setHidden(id, hidden) {
      const post = items.find((p) => p._id === id);
      if (!post) return null;
      if (hidden) hiddenIds.add(id);
      else hiddenIds.delete(id);
      return moderated(post);
    },
    async create(authorUid, input) {
      return insert(authorUid, input);
    },
    // No await between the check and the insert, so concurrent calls cannot interleave here.
    async createOnce(authorUid, input, clientRequestId) {
      const existing = items.find((p) => p.clientRequestId === clientRequestId);
      if (!existing) return { kind: 'created', post: insert(authorUid, input, clientRequestId) };
      return existing.authorUid === authorUid ? { kind: 'repeated', post: toDTO(existing) } : { kind: 'conflict' };
    },
    async setReaction(id, reaction, uid, on) {
      const post = items.find((p) => p._id === id && visible(p));
      if (!post) return null;
      const field = REACTION_FIELD[reaction];
      const without = post[field].filter((u) => u !== uid);
      post[field] = on ? [...without, uid] : without;
      return { ...post, likedBy: [...post.likedBy], verifiedBy: [...post.verifiedBy] };
    },
  };
}
