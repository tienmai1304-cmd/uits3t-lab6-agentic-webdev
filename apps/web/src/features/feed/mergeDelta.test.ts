import { describe, expect, it } from 'vitest';
import type { Post } from '../../types/post';
import { prependUnique } from './mergeDelta';

const post = (id: string): Post => ({
  _id: id,
  authorUid: 'u1',
  username: 'mod',
  caption: `post ${id}`,
  mediaUrl: 'https://cdn.example.com/a.webp',
  createdAt: '2026-12-01T10:00:00.000Z',
});

describe('prependUnique', () => {
  it('prepends a new post to the front', () => {
    expect(prependUnique([post('a')], post('b')).map((p) => p._id)).toEqual(['b', 'a']);
  });

  it('returns the same reference for a duplicate _id (race with optimistic insert)', () => {
    const prev = [post('a'), post('b')];
    expect(prependUnique(prev, post('b'))).toBe(prev);
  });
});
