/** The subset of the pusher-js API the feed relies on, so a fake can stand in. */
export interface RealtimeChannel {
  bind(event: string, callback: (data: unknown) => void): void;
  unbind_all(): void;
}

export interface RealtimeClient {
  subscribe(channel: string): RealtimeChannel;
  unsubscribe(channel: string): void;
  disconnect(): void;
}

export type RealtimeFactory = () => RealtimeClient;
