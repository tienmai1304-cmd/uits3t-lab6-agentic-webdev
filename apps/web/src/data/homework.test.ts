import { describe, expect, it } from 'vitest';
import { findHomework, HOMEWORK } from './homework';

describe('homework registry', () => {
  it('lists the three homework routes with unique slugs', () => {
    expect(HOMEWORK.map((h) => h.slug)).toEqual(['1', '2', '3']);
  });

  it('finds by slug and returns undefined for unknown', () => {
    expect(findHomework('2')?.code).toBe('HW 2');
    expect(findHomework('9')).toBeUndefined();
    expect(findHomework(undefined)).toBeUndefined();
  });
});
