import mongoose, { Schema, type InferSchemaType, type Model } from 'mongoose';

/**
 * Mongoose Post schema: async/await only (no error-first callbacks),
 * timestamps for createdAt/updatedAt, and indexes that match the feed query
 * `.find().sort({ createdAt: -1 })` and per-author lookups.
 */
const PostSchema = new Schema(
  {
    authorUid: { type: String, required: true, index: true },
    username: { type: String, required: true, trim: true, maxlength: 40 },
    caption: { type: String, required: true, trim: true, maxlength: 280 },
    mediaUrl: { type: String, required: true },
    /** One id per user action, made in the browser. Posts from older clients do not have it. */
    clientRequestId: { type: String },
    /** Set by a moderator. Missing means visible, so older posts need no migration. */
    hidden: { type: Boolean },
    // Reactions store verified uids (Firebase/demo), so a user can like/verify at most once.
    likedBy: { type: [String], default: [] },
    verifiedBy: { type: [String], default: [] },
  },
  { timestamps: true },
);

PostSchema.index({ createdAt: -1 });
// Keyset pagination sorts by { createdAt: -1, _id: -1 } (see posts/cursor.ts).
PostSchema.index({ createdAt: -1, _id: -1 });
PostSchema.index({ authorUid: 1, createdAt: -1 });
// Partial: posts without an id (older ones, or from older clients) stay out of the index and never collide.
PostSchema.index({ clientRequestId: 1 }, { unique: true, partialFilterExpression: { clientRequestId: { $type: 'string' } } });

export type PostDoc = InferSchemaType<typeof PostSchema> & { _id: unknown };

type PostShape = InferSchemaType<typeof PostSchema>;

// `models` is not a named ESM export of mongoose; reach it via the default export.
export const PostModel: Model<PostShape> =
  (mongoose.models.Post as Model<PostShape> | undefined) ?? mongoose.model<PostShape>('Post', PostSchema);

/** Waits for the unique index: until it exists, a retried request could be stored twice. */
export async function preparePostIndexes(): Promise<void> {
  await PostModel.init();
}
