import { useEffect, useRef, useState } from 'react';
import { PostSchema, type Post } from '../../types/post';
import { defaultRealtimeFactory, type RealtimeFactory } from '../realtime';
import { prependUnique } from './mergeDelta';

interface Options {
  channel?: string;
  event?: string;
  factory?: RealtimeFactory;
}

/**
 * Real-time delta feed: instead of refetching the whole /posts collection on
 * every event, validate the pushed document with Zod and prepend it
 * (deduplicated by _id). Cleans up bindings and the socket on unmount.
 */
export function usePusherDelta(initialPosts: Post[], options: Options = {}) {
  const { channel = 'posts', event = 'inserted', factory = defaultRealtimeFactory } = options;
  const [posts, setPosts] = useState<Post[]>(initialPosts);
  const [rejected, setRejected] = useState(0);
  // Keep the latest factory without re-subscribing when the caller re-renders.
  const factoryRef = useRef(factory);

  useEffect(() => {
    const client = factoryRef.current();
    const ch = client.subscribe(channel);
    ch.bind(event, (raw: unknown) => {
      const parsed = PostSchema.safeParse(raw);
      if (!parsed.success) {
        setRejected((n) => n + 1);
        return;
      }
      setPosts((prev) => prependUnique(prev, parsed.data));
    });
    return () => {
      ch.unbind_all();
      client.unsubscribe(channel);
      client.disconnect();
    };
  }, [channel, event]);

  /** Optimistic local insert; the later broadcast of the same _id is ignored. */
  const addLocal = (post: Post) => setPosts((prev) => prependUnique(prev, post));

  return { posts, rejected, addLocal };
}
