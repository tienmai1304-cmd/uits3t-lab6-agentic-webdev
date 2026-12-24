import { describe, expect, it } from 'vitest';
import { INITIAL_PULSE, pulseReducer, selectPetition, visibleCount, type PulseAction } from './pulseReducer';

describe('pulseReducer', () => {
  const initial = Object.freeze(INITIAL_PULSE);

  it('changes state without mutating the input', () => {
    const open = pulseReducer(initial, { type: 'drawer/set', open: true });
    expect(open.drawerOpen).toBe(true);
    expect(initial.drawerOpen).toBe(false);
    expect(pulseReducer(open, { type: 'drawer/set', open: false })).toEqual(initial);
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

describe('petition counter', () => {
  const run = (...actions: PulseAction[]) => {
    const state = actions.reduce(pulseReducer, INITIAL_PULSE);
    return { ...selectPetition(state, 'd'), shown: visibleCount(selectPetition(state, 'd')) };
  };
  const loaded = { type: 'petition/synced', id: 'd', count: 742 } as const;
  const signing = { type: 'petition/signing', id: 'd' } as const;
  const echo = { type: 'petition/synced', id: 'd', count: 743 } as const;
  const confirmed = { type: 'petition/signed', id: 'd', count: 743 } as const;

  it('shows +1 at once and never counts the realtime echo twice, in either order', () => {
    expect(run(loaded, signing).shown).toBe(743);
    expect(run(loaded, signing, echo).shown).toBe(743);
    expect(run(loaded, signing, echo, confirmed).shown).toBe(743);
    expect(run(loaded, signing, confirmed, echo).shown).toBe(743);
  });

  it('includes other signatures that arrive while ours is pending', () => {
    expect(run(loaded, signing, { ...echo, count: 750 }, { ...confirmed, count: 751 })).toMatchObject({ shown: 751, signed: true });
  });

  it('rolls back on failure and can be tried again', () => {
    const failed = { type: 'petition/failed', id: 'd', error: 'offline' } as const;
    expect(run(loaded, signing, failed)).toMatchObject({ shown: 742, signed: false, error: 'offline' });
    expect(run(loaded, signing, failed, signing)).toMatchObject({ shown: 743, error: null });
  });

  it('ignores a double click, a late lower count and signing again', () => {
    expect(run(loaded, signing, signing).shown).toBe(743);
    expect(run(echo, loaded).shown).toBe(743);
    expect(run(loaded, confirmed, signing)).toMatchObject({ shown: 743, optimistic: null });
  });

  it('forgets who signed, but not the counts, when the account changes', () => {
    expect(run(loaded, confirmed, { type: 'petition/forgotten' })).toMatchObject({ shown: 743, signed: false });
  });
});
