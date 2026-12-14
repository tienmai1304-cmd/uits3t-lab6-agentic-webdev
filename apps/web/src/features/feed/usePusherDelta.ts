import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { PostSchema, type Post } from '../../types/post';
import { defaultRealtimeFactory, type RealtimeFactory } from '../realtime';
import { prependUnique } from './mergeDelta';

interface RealtimeOptions {
  channel?: string;
  event?: string;
  factory?: RealtimeFactory;
}

interface RealtimePostsOptions extends RealtimeOptions {
  onPost: (post: Post) => void;
  onReject?: (raw: unknown) => void;
}

/**
 * Subscribes to one realtime event and hands over Zod-validated Posts.
 * The effect depends only on what it subscribes to (channel + event); the
 * latest callbacks are read through an Effect Event, so re-renders never
 * re-subscribe. Cleanup unbinds, unsubscribes and disconnects the socket.
 */
export function useRealtimePosts({ channel = 'posts', event = 'inserted', factory = defaultRealtimeFactory, onPost, onReject }: RealtimePostsOptions) {
  // Keep the first factory without re-subscribing when the caller re-renders.
  const factoryRef = useRef(factory);
  const handle = useEffectEvent((raw: unknown) => {
    const parsed = PostSchema.safeParse(raw);
    if (parsed.success) onPost(parsed.data);
    else onReject?.(raw);
  });

  useEffect(() => {
    const client = factoryRef.current();
    const ch = client.subscribe(channel);
    ch.bind(event, (raw: unknown) => handle(raw));
    return () => {
      ch.unbind_all();
      client.unsubscribe(channel);
      client.disconnect();
    };
  }, [channel, event]);
}

/**
 * Real-time delta feed: instead of refetching the whole /posts collection on
 * every event, validate the pushed document with Zod and prepend it
 * (deduplicated by _id).
 */
export function usePusherDelta(initialPosts: Post[], options: RealtimeOptions = {}) {
  const [posts, setPosts] = useState<Post[]>(initialPosts);
  const [rejected, setRejected] = useState(0);

  useRealtimePosts({
    ...options,
    onPost: (post) => setPosts((prev) => prependUnique(prev, post)),
    onReject: () => setRejected((n) => n + 1),
  });

  /** Optimistic local insert; the later broadcast of the same _id is ignored. */
  const addLocal = (post: Post) => setPosts((prev) => prependUnique(prev, post));

  return { posts, rejected, addLocal };
}
