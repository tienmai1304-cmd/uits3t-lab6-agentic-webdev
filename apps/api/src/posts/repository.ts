import mongoose from 'mongoose';
import { z } from 'zod';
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
}

export type Reaction = 'like' | 'verify';
const REACTION_FIELD = { like: 'likedBy', verify: 'verifiedBy' } as const;

export interface PostPage {
  items: PostDTO[];
  /** Pass back as ?cursor= to get the next page; null on the last page. */
  nextCursor: string | null;
}

export const CreatePostSchema = z.object({
  username: z.string().trim().min(1).max(40),
  caption: z.string().trim().min(1).max(280),
  mediaUrl: z.url(),
});
export type CreatePostInput = z.infer<typeof CreatePostSchema>;

export interface ListOptions {
  limit: number;
  cursor?: FeedCursor | undefined;
}

export interface PostRepository {
  readonly kind: 'mongo' | 'memory';
  list(options: ListOptions): Promise<PostPage>;
  /** null when no post has this id (including ids that are not valid ObjectIds). */
  get(id: string): Promise<PostDTO | null>;
  create(authorUid: string, input: CreatePostInput): Promise<PostDTO>;
  /** Idempotent set (not toggle): adds or removes `uid` for the reaction. null when the post does not exist. */
  setReaction(id: string, reaction: Reaction, uid: string, on: boolean): Promise<PostDTO | null>;
}

/** Fetch limit + 1 rows: the extra row only tells us whether a next page exists. */
function toPage(rows: PostDTO[], limit: number): PostPage {
  const items = rows.slice(0, limit);
  const last = items[items.length - 1];
  return { items, nextCursor: rows.length > limit && last ? encodeCursor(last) : null };
}

interface LeanPost {
  _id: unknown;
  authorUid: string;
  username: string;
  caption: string;
  mediaUrl: string;
  createdAt: Date | string;
  likedBy?: string[] | null | undefined;
  verifiedBy?: string[] | null | undefined;
}

function toDTO(d: LeanPost): PostDTO {
  return {
    _id: String(d._id),
    authorUid: d.authorUid,
    username: d.username,
    caption: d.caption,
    mediaUrl: d.mediaUrl,
    createdAt: new Date(d.createdAt).toISOString(),
    likedBy: [...(d.likedBy ?? [])],
    verifiedBy: [...(d.verifiedBy ?? [])],
  };
}

export function createMongoRepository(): PostRepository {
  return {
    kind: 'mongo',
    async list({ limit, cursor }) {
      let filter = {};
      if (cursor) {
        if (!mongoose.isValidObjectId(cursor.id)) throw new HttpError(400, 'Invalid cursor');
        const t = new Date(cursor.t);
        const id = new mongoose.Types.ObjectId(cursor.id);
        filter = { $or: [{ createdAt: { $lt: t } }, { createdAt: t, _id: { $lt: id } }] };
      }
      const docs = await PostModel.find(filter).sort({ createdAt: -1, _id: -1 }).limit(limit + 1).lean();
      return toPage(docs.map(toDTO), limit);
    },
    async get(id) {
      if (!mongoose.isValidObjectId(id)) return null;
      const doc = await PostModel.findById(id).lean();
      return doc ? toDTO(doc) : null;
    },
    async create(authorUid, input) {
      const doc = await PostModel.create({ ...input, authorUid });
      return toDTO(doc.toObject());
    },
    async setReaction(id, reaction, uid, on) {
      if (!mongoose.isValidObjectId(id)) return null;
      const field = REACTION_FIELD[reaction];
      const update = on ? { $addToSet: { [field]: uid } } : { $pull: { [field]: uid } };
      const doc = await PostModel.findByIdAndUpdate(id, update, { returnDocument: 'after' }).lean();
      return doc ? toDTO(doc) : null;
    },
  };
}

/** Used when MONGODB_URI is not set (lab demo, unit tests). Same ordering and cursor rules as Mongo. */
export function createMemoryRepository(options: { now?: () => Date } = {}): PostRepository {
  const now = options.now ?? (() => new Date());
  const items: PostDTO[] = [];
  return {
    kind: 'memory',
    async list({ limit, cursor }) {
      const sorted = [...items].sort(compareFeedOrder);
      const rows = cursor ? sorted.filter((p) => isAfterCursor(p, cursor)) : sorted;
      return toPage(rows.slice(0, limit + 1), limit);
    },
    async get(id) {
      return items.find((p) => p._id === id) ?? null;
    },
    async create(authorUid, input) {
      const post: PostDTO = {
        _id: crypto.randomUUID(),
        authorUid,
        ...input,
        createdAt: now().toISOString(),
        likedBy: [],
        verifiedBy: [],
      };
      items.push(post);
      return post;
    },
    async setReaction(id, reaction, uid, on) {
      const post = items.find((p) => p._id === id);
      if (!post) return null;
      const field = REACTION_FIELD[reaction];
      const without = post[field].filter((u) => u !== uid);
      post[field] = on ? [...without, uid] : without;
      return { ...post, likedBy: [...post.likedBy], verifiedBy: [...post.verifiedBy] };
    },
  };
}
