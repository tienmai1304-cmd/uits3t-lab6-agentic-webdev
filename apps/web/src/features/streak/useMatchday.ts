import { useEffect, useEffectEvent, useReducer, useRef, useState } from 'react';
import { defaultRealtimeFactory, type RealtimeFactory } from '../realtime';
import { initLeague, leagueReducer } from './leagueReducer';
import { FanReactionSchema, MatchSchema } from './schemas';
import { SEED_MATCHES, SEED_REACTIONS, SEED_TABLE } from './seed';

export const MATCHDAY_CHANNEL = 'matchday';
export const RESULT_EVENT = 'result';
export const REACTION_EVENT = 'reaction';

export type League = ReturnType<typeof useMatchday>;

/**
 * League state fed by the realtime adapter (Pusher with keys, demo bus without).
 * Every payload is Zod-validated; invalid ones are counted, never applied.
 */
export function useMatchday(factory: RealtimeFactory = defaultRealtimeFactory) {
  const [state, dispatch] = useReducer(leagueReducer, undefined, () => initLeague(SEED_MATCHES, SEED_TABLE, SEED_REACTIONS));
  const [rejected, setRejected] = useState(0);
  const factoryRef = useRef(factory);

  const onResult = useEffectEvent((raw: unknown) => {
    const parsed = MatchSchema.safeParse(raw);
    if (parsed.success) dispatch({ type: 'result', match: parsed.data });
    else setRejected((n) => n + 1);
  });
  const onReaction = useEffectEvent((raw: unknown) => {
    const parsed = FanReactionSchema.safeParse(raw);
    if (parsed.success) dispatch({ type: 'reaction', reaction: parsed.data });
    else setRejected((n) => n + 1);
  });

  useEffect(() => {
    const client = factoryRef.current();
    const ch = client.subscribe(MATCHDAY_CHANNEL);
    ch.bind(RESULT_EVENT, (raw) => onResult(raw));
    ch.bind(REACTION_EVENT, (raw) => onReaction(raw));
    return () => {
      ch.unbind_all();
      client.unsubscribe(MATCHDAY_CHANNEL);
      client.disconnect();
    };
  }, []);

  return { state, rejected };
}
