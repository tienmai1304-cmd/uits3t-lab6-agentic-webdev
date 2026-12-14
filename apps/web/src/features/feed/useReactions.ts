import { useCallback, useRef, useState, type Dispatch } from 'react';
import type { Post, Reaction } from '../../types/post';
import { hasReacted, type FeedAction } from './feedReducer';
import { setReaction as defaultSetReaction } from './postsApi';

type SetReaction = typeof defaultSetReaction;

/**
 * Optimistic like/verify: flip the button at once, PATCH the absolute value,
 * roll back and report on failure. Only the newest request per post+reaction
 * may overwrite the card, so out-of-order responses cannot resurrect old state.
 */
export function useReactions(
  dispatch: Dispatch<FeedAction>,
  getToken: () => Promise<string | null>,
  uid: string,
  send: SetReaction = defaultSetReaction,
) {
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(new Map<string, number>());

  const toggle = useCallback(
    async (post: Post, reaction: Reaction) => {
      const on = !hasReacted(post, reaction, uid);
      const key = `${post._id}:${reaction}`;
      const seq = (latest.current.get(key) ?? 0) + 1;
      latest.current.set(key, seq);
      setError(null);
      dispatch({ type: 'reactionSet', id: post._id, reaction, uid, on });
      try {
        const token = await getToken();
        if (!token) throw new Error('Your session expired. Sign in again.');
        const saved = await send(token, post._id, reaction, on);
        if (latest.current.get(key) === seq) dispatch({ type: 'postReplaced', post: saved });
      } catch (err) {
        if (latest.current.get(key) !== seq) return;
        dispatch({ type: 'reactionSet', id: post._id, reaction, uid, on: !on });
        setError(err instanceof Error ? err.message : 'Saving failed');
      }
    },
    [dispatch, getToken, uid, send],
  );

  return { toggle, error, clearError: () => setError(null) };
}
