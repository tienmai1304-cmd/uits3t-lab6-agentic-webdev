import { describe, expect, it } from 'vitest';
import { PostModel } from './model.js';

describe('PostModel', () => {
  it('loads under native ESM and declares feed indexes', () => {
    const indexes = PostModel.schema.indexes().map(([fields]) => fields);
    expect(indexes).toContainEqual({ createdAt: -1 });
    expect(indexes).toContainEqual({ authorUid: 1, createdAt: -1 });
    expect(indexes).toContainEqual({ createdAt: -1, _id: -1 });
  });

  it('enables timestamps and requires core fields', () => {
    expect(PostModel.schema.get('timestamps')).toBe(true);
    const err = new PostModel({}).validateSync();
    expect(Object.keys(err?.errors ?? {}).sort()).toEqual(['authorUid', 'caption', 'mediaUrl', 'username']);
  });
});
