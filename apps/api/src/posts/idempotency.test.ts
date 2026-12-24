import { describe, expect, it } from 'vitest';
import { createMemoryRepository } from './repository.js';

const post = { username: 'fan', caption: 'round 12', mediaUrl: 'https://cdn.example.com/a.png' };

describe('createOnce in memory', () => {
  it('10 identical requests at once store one post and all get it back', async () => {
    const repo = createMemoryRepository();
    const id = crypto.randomUUID();
    const outcomes = await Promise.all(Array.from({ length: 10 }, () => repo.createOnce('u1', post, id)));
    expect(outcomes.map((o) => o.kind).sort()).toEqual(['created', ...Array<string>(9).fill('repeated')]);
    expect(new Set(outcomes.map((o) => (o.kind === 'conflict' ? null : o.post._id))).size).toBe(1);
    expect((await repo.list({ limit: 50 })).items).toHaveLength(1);
  });

  it('a repeat with another image and caption still returns the first post', async () => {
    const repo = createMemoryRepository();
    const id = crypto.randomUUID();
    const first = await repo.createOnce('u1', post, id);
    const again = await repo.createOnce('u1', { ...post, caption: 'changed', mediaUrl: 'https://cdn.example.com/b.png' }, id);
    expect(again).toEqual({ ...first, kind: 'repeated' });
  });

  it('the id of another author is a conflict that carries no post', async () => {
    const repo = createMemoryRepository();
    const id = crypto.randomUUID();
    await repo.createOnce('u1', post, id);
    expect(await repo.createOnce('u2', post, id)).toEqual({ kind: 'conflict' });
  });

  it('posts without an id never collide', async () => {
    const repo = createMemoryRepository();
    await Promise.all([repo.create('u1', post), repo.create('u1', post)]);
    const { items } = await repo.list({ limit: 50 });
    expect(items).toHaveLength(2);
    expect(items[0]).not.toHaveProperty('clientRequestId');
  });
});
