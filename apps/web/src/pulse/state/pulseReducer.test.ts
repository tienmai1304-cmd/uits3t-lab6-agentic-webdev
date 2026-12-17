import { describe, expect, it } from 'vitest';
import { initPulse, pulseReducer } from './pulseReducer';

describe('pulseReducer', () => {
  const initial = Object.freeze(initPulse('light'));

  it('toggles the theme without mutating the input', () => {
    const dark = pulseReducer(initial, { type: 'theme/toggled' });
    expect(dark.theme).toBe('dark');
    expect(initial.theme).toBe('light');
    expect(pulseReducer(dark, { type: 'theme/toggled' })).toEqual(initial);
  });

  it('opens and closes the drawer and the sign-in dialog independently', () => {
    const drawer = pulseReducer(initial, { type: 'drawer/set', open: true });
    const both = pulseReducer(drawer, { type: 'auth/set', open: true });
    expect(both).toMatchObject({ drawerOpen: true, authOpen: true });
    expect(pulseReducer(both, { type: 'drawer/set', open: false })).toMatchObject({ drawerOpen: false, authOpen: true });
  });

  it('keeps the same reference for no-op actions', () => {
    expect(pulseReducer(initial, { type: 'drawer/set', open: false })).toBe(initial);
    expect(pulseReducer(initial, { type: 'auth/set', open: false })).toBe(initial);
    expect(pulseReducer(initial, { type: 'notice/set', message: '' })).toBe(initial);
  });
});
