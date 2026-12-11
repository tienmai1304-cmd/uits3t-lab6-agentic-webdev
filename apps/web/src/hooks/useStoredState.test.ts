import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { readStored, useStoredState } from './useStoredState';

const Schema = z.array(z.string());

describe('useStoredState', () => {
  beforeEach(() => localStorage.clear());

  it('persists updates to localStorage', () => {
    const { result } = renderHook(() => useStoredState('k', Schema, []));
    act(() => result.current[1](['a']));
    expect(JSON.parse(localStorage.getItem('k')!)).toEqual(['a']);
  });

  it('falls back when stored JSON is corrupt or has the wrong shape', () => {
    localStorage.setItem('k', '{not json');
    expect(readStored('k', Schema, ['x'])).toEqual(['x']);
    localStorage.setItem('k', JSON.stringify({ evil: true }));
    expect(readStored('k', Schema, ['x'])).toEqual(['x']);
  });
});
