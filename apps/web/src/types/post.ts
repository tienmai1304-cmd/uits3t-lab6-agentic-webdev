import { z } from 'zod';

/** Strict Zod v4 Post contract (Part 2, Sprint 1 code contract). */
export const PostSchema = z.object({
  _id: z.string().min(1),
  authorUid: z.string().min(1),
  username: z.string().min(1),
  caption: z.string(),
  mediaUrl: z.url(),
  createdAt: z.iso.datetime(),
});
export type Post = z.infer<typeof PostSchema>;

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
