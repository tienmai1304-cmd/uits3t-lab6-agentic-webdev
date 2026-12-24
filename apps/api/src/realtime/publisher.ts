/** Server → browser fan-out of feed deltas (the web app subscribes with pusher-js). */
export const POSTS_CHANNEL = 'posts';
export const POST_CREATED = 'post.created';
/** A moderator hid a post; payload { _id }. The reason stays in the moderation log. */
export const POST_HIDDEN = 'post.hidden';

/** S3T Pulse petition counters; payload { dossierId, petitionCount }. */
export const PULSE_CHANNEL = 'pulse';
export const PETITION_UPDATED = 'petition.updated';

export interface RealtimePublisher {
  readonly name: 'pusher' | 'noop';
  publish(channel: string, event: string, data: unknown): Promise<void>;
}

/** Demo mode (no PUSHER_* env): nothing leaves the server. */
export const noopPublisher: RealtimePublisher = {
  name: 'noop',
  async publish() {},
};

export interface PusherConfig {
  appId: string;
  key: string;
  secret: string;
  cluster: string;
}

/** Minimal surface of the `pusher` server SDK, so tests can pass a fake. */
export interface PusherLike {
  trigger(channel: string, event: string, data: unknown): Promise<unknown>;
}

export function createPusherPublisher(client: PusherLike): RealtimePublisher {
  return {
    name: 'pusher',
    async publish(channel, event, data) {
      await client.trigger(channel, event, data);
    },
  };
}

/** Real Pusher Channels client; keys come from server env only (never VITE_*). */
export async function connectPusher(cfg: PusherConfig): Promise<RealtimePublisher> {
  const { default: Pusher } = await import('pusher');
  return createPusherPublisher(new Pusher({ ...cfg, useTLS: true }));
}

/**
 * The post is already stored when we publish, so a Pusher outage must not turn
 * a successful create into a 500: log (without payload or keys) and move on.
 * Clients still converge on the next page load.
 */
export async function publishSafely(publisher: RealtimePublisher, channel: string, event: string, data: unknown): Promise<boolean> {
  try {
    await publisher.publish(channel, event, data);
    return true;
  } catch (err) {
    console.error(`[api] realtime publish ${channel}/${event} failed: ${(err as Error).message}`);
    return false;
  }
}
