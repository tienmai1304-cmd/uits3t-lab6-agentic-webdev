import { useEffect, useReducer, type ReactNode } from 'react';
import { useAuthSession } from '../../features/auth/useAuthSession';
import { useMatchday } from '../../features/streak/useMatchday';
import { usePetitionFeed } from '../hooks/usePetitionFeed';
import { LeagueContext, PulseDispatchContext, PulseStateContext, SessionContext } from './contexts';
import { INITIAL_PULSE, pulseReducer } from './pulseReducer';

export function PulseProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(pulseReducer, INITIAL_PULSE);
  const session = useAuthSession();
  const league = useMatchday();
  usePetitionFeed(dispatch);

  const uid = session.user?.uid ?? null;
  useEffect(() => () => dispatch({ type: 'petition/forgotten' }), [uid]);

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
