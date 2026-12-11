import { z } from 'zod';
import { PostModel } from './model.js';

export interface PostDTO {
  _id: string;
  authorUid: string;
  username: string;
  caption: string;
  mediaUrl: string;
  createdAt: string;
}

export const CreatePostSchema = z.object({
  username: z.string().trim().min(1).max(40),
  caption: z.string().trim().min(1).max(280),
  mediaUrl: z.url(),
});
export type CreatePostInput = z.infer<typeof CreatePostSchema>;

export interface PostRepository {
  readonly kind: 'mongo' | 'memory';
  latest(limit: number): Promise<PostDTO[]>;
  create(authorUid: string, input: CreatePostInput): Promise<PostDTO>;
}

export function createMongoRepository(): PostRepository {
  return {
    kind: 'mongo',
    async latest(limit) {
      const docs = await PostModel.find().sort({ createdAt: -1 }).limit(limit).lean();
      return docs.map((d) => ({
        _id: String(d._id),
        authorUid: d.authorUid,
        username: d.username,
        caption: d.caption,
        mediaUrl: d.mediaUrl,
        createdAt: new Date(d.createdAt).toISOString(),
      }));
    },
    async create(authorUid, input) {
      const doc = await PostModel.create({ ...input, authorUid });
      return {
        _id: String(doc._id),
        authorUid,
        ...input,
        createdAt: doc.createdAt.toISOString(),
      };
    },
  };
}

/** Used when MONGODB_URI is not set (lab demo, unit tests). */
export function createMemoryRepository(): PostRepository {
  const items: PostDTO[] = [];
  return {
    kind: 'memory',
    async latest(limit) {
      return items.slice(0, limit);
    },
    async create(authorUid, input) {
      const post: PostDTO = { _id: crypto.randomUUID(), authorUid, ...input, createdAt: new Date().toISOString() };
      items.unshift(post);
      return post;
    },
  };
}
