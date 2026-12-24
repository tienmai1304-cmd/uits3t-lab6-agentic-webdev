import { describe, expect, it } from 'vitest';
import { PostModel } from './model.js';

describe('PostModel', () => {
  it('loads under native ESM and declares feed indexes', () => {
    const indexes = PostModel.schema.indexes().map(([fields]) => fields);
    expect(indexes).toContainEqual({ createdAt: -1 });
    expect(indexes).toContainEqual({ authorUid: 1, createdAt: -1 });
    expect(indexes).toContainEqual({ createdAt: -1, _id: -1 });
  });

  it('keeps clientRequestId unique, but only for posts that have one', () => {
    const [, options] = PostModel.schema.indexes().find(([fields]) => 'clientRequestId' in fields) ?? [];
    expect(options).toMatchObject({ unique: true, partialFilterExpression: { clientRequestId: { $type: 'string' } } });
    // Optional: a post from an older client is still valid.
    const old = new PostModel({ authorUid: 'u', username: 'fan', caption: 'c', mediaUrl: 'https://cdn.example.com/a.png' });
    expect(old.validateSync()).toBeUndefined();
  });

  it('enables timestamps and requires core fields', () => {
    expect(PostModel.schema.get('timestamps')).toBe(true);
    const err = new PostModel({}).validateSync();
    expect(Object.keys(err?.errors ?? {}).sort()).toEqual(['authorUid', 'caption', 'mediaUrl', 'username']);
  });
});
