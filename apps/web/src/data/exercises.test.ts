import { describe, expect, it } from 'vitest';
import { EXERCISES, findExercise } from './exercises';

describe('exercise registry', () => {
  it('has unique slugs', () => {
    const slugs = EXERCISES.map((e) => e.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it('finds by slug and returns undefined for unknown', () => {
    expect(findExercise('0-1')?.code).toBe('0.1');
    expect(findExercise('9-9')).toBeUndefined();
  });
});
