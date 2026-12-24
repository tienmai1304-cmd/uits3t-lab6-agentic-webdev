import { z } from 'zod';

/** Strict Zod v4 Post contract (Part 2, Sprint 1 code contract). */
export const PostSchema = z.object({
  _id: z.string().min(1),
  authorUid: z.string().min(1),
  username: z.string().min(1),
  caption: z.string(),
  mediaUrl: z.url(),
  createdAt: z.iso.datetime(),
  /** Uids that liked / verified the post (HW1 API). Optional: Ex 0.2 seeds and older payloads omit them. */
  likedBy: z.array(z.string()).optional(),
  verifiedBy: z.array(z.string()).optional(),
  /** Id of the user action that made the post; missing on older posts. */
  clientRequestId: z.uuid().optional(),
});
export type Post = z.infer<typeof PostSchema>;
export type Reaction = 'like' | 'verify';

export const StorySchema = z.object({
  _id: z.string().min(1),
  player: z.string().min(1),
  headline: z.string(),
  createdAt: z.iso.datetime(),
});
export type Story = z.infer<typeof StorySchema>;

export interface PostProps {
  post: Post;
}

export interface StoryProps {
  story: Story;
}
