import { useEffect, useReducer, type ReactNode } from 'react';
import { z } from 'zod';
import { useAuthSession } from '../../features/auth/useAuthSession';
import { useMatchday } from '../../features/streak/useMatchday';
import { readStored } from '../../hooks/useStoredState';
import { usePetitionFeed } from '../hooks/usePetitionFeed';
import { LeagueContext, PulseDispatchContext, PulseStateContext, SessionContext } from './contexts';
import { initPulse, pulseReducer, type Theme } from './pulseReducer';

export const THEME_KEY = 'pulse.theme';

function initialTheme(): Theme {
  const system: Theme = window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  return readStored(THEME_KEY, z.enum(['light', 'dark']), system);
}

export function PulseProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(pulseReducer, undefined, () => initPulse(initialTheme()));
  const session = useAuthSession();
  const league = useMatchday();
  usePetitionFeed(dispatch);

  const uid = session.user?.uid ?? null;
  useEffect(() => () => dispatch({ type: 'petition/forgotten' }), [uid]);

  const { theme } = state;
  useEffect(() => {
    try {
      localStorage.setItem(THEME_KEY, JSON.stringify(theme));
    } catch {
      // Storage disabled: the theme lasts for this visit only.
    }
  }, [theme]);

  return (
    <PulseDispatchContext value={dispatch}>
      <SessionContext value={session}>
        <LeagueContext value={league}>
          <PulseStateContext value={state}>{children}</PulseStateContext>
        </LeagueContext>
      </SessionContext>
    </PulseDispatchContext>
  );
}
