import { EventEmitter } from 'node:events';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createPusherPublisher } from '../realtime/publisher.js';
import { broadcastPetitionChanges, type ChangeFeed } from './changeStream.js';

class FakeFeed extends EventEmitter {
  close = vi.fn(async () => undefined);
}
const setup = () => {
  const feed = new FakeFeed();
  const trigger = vi.fn(async () => ({}));
  const broadcast = broadcastPetitionChanges(createPusherPublisher({ trigger }), () => feed as unknown as ChangeFeed);
  return { feed, trigger, broadcast };
};
afterEach(() => vi.restoreAllMocks());

describe('petition change stream', () => {
  it('turns a counter change into the same payload the route publishes', () => {
    const { feed, trigger } = setup();
    feed.emit('change', { documentKey: { _id: 'abc' }, updateDescription: { updatedFields: { petitionCount: 8 } } });
    expect(trigger).toHaveBeenCalledWith('pulse', 'petition.updated', { dossierId: 'abc', petitionCount: 8 });
  });

  it('ignores changes without a counter', () => {
    const { feed, trigger } = setup();
    feed.emit('change', { documentKey: { _id: 'abc' }, updateDescription: { updatedFields: { title: 'x' } } });
    feed.emit('change', null);
    expect(trigger).not.toHaveBeenCalled();
  });

  it('hands publishing back to the route when the stream dies', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { feed, broadcast } = setup();
    expect(broadcast.active()).toBe(true);
    feed.emit('error', new Error('not a replica set'));
    expect(broadcast.active()).toBe(false);
    await broadcast.close();
    expect(feed.close).toHaveBeenCalled();
  });
});
