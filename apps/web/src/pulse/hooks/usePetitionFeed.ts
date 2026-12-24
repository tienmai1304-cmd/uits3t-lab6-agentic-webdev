import { useEffect, useRef, type Dispatch } from 'react';
import { defaultRealtimeFactory, type RealtimeFactory } from '../../features/realtime';
import { PetitionUpdateSchema } from '../schemas';
import type { PulseAction } from '../state/pulseReducer';

export const PULSE_CHANNEL = 'pulse';
export const PETITION_UPDATED = 'petition.updated';

/**
 * Live counters from Pusher (demo bus without keys). Events carry the absolute
 * count, not "+1", so missed, repeated or reordered messages cannot corrupt it.
 */
export function usePetitionFeed(dispatch: Dispatch<PulseAction>, factory: RealtimeFactory = defaultRealtimeFactory) {
  const factoryRef = useRef(factory);
  useEffect(() => {
    const client = factoryRef.current();
    const channel = client.subscribe(PULSE_CHANNEL);
    channel.bind(PETITION_UPDATED, (raw) => {
      const update = PetitionUpdateSchema.safeParse(raw);
      if (update.success) dispatch({ type: 'petition/synced', id: update.data.dossierId, count: update.data.petitionCount });
    });
    return () => {
      channel.unbind_all();
      client.unsubscribe(PULSE_CHANNEL);
      client.disconnect();
    };
  }, [dispatch]);
}
