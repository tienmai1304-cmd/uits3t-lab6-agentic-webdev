import { z } from 'zod';
import { PETITION_UPDATED, PULSE_CHANNEL, publishSafely, type RealtimePublisher } from '../realtime/publisher.js';
import { DossierModel } from './model.js';

/** Minimal change-stream surface, so tests can drive it without a database. */
export interface ChangeFeed {
  on(event: 'change', listener: (change: unknown) => void): unknown;
  on(event: 'error', listener: (err: Error) => void): unknown;
  close(): Promise<unknown>;
}

const CounterChange = z.object({
  documentKey: z.object({ _id: z.unknown().transform(String) }),
  updateDescription: z.object({ updatedFields: z.object({ petitionCount: z.number().int() }) }),
});

/** Only updates that touched petitionCount; edits to the text do not wake anybody up. */
export const openCounterFeed = (): ChangeFeed =>
  DossierModel.watch([
    { $match: { operationType: 'update', 'updateDescription.updatedFields.petitionCount': { $exists: true } } },
  ]) as unknown as ChangeFeed;

export interface PetitionBroadcast {
  /** While true, the petition route must not publish the same update itself. */
  active(): boolean;
  close(): Promise<void>;
}

/**
 * MongoDB change stream → Pusher. Covers writes from every API instance and from
 * scripts, not only from this process. The driver resumes after network errors by
 * itself; if the stream still dies, active() turns false and the route publishes again.
 */
export function broadcastPetitionChanges(publisher: RealtimePublisher, open: () => ChangeFeed = openCounterFeed): PetitionBroadcast {
  const feed = open();
  let active = true;
  feed.on('change', (change) => {
    const parsed = CounterChange.safeParse(change);
    if (!parsed.success) return;
    const { documentKey, updateDescription } = parsed.data;
    void publishSafely(publisher, PULSE_CHANNEL, PETITION_UPDATED, {
      dossierId: documentKey._id,
      petitionCount: updateDescription.updatedFields.petitionCount,
    });
  });
  feed.on('error', (err) => {
    active = false;
    console.error(`[api] petition change stream stopped, the route publishes instead: ${err.message}`);
  });
  return {
    active: () => active,
    async close() {
      active = false;
      await feed.close();
    },
  };
}
