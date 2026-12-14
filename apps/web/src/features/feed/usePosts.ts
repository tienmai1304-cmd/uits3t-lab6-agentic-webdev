import { useCallback, useEffect, useReducer, useRef } from 'react';
import type { Post } from '../../types/post';
import { feedReducer, initialFeedState } from './feedReducer';
import { fetchPostsPage, type FetchPostsPage } from './postsApi';

interface UsePostsOptions {
  fetchPage?: FetchPostsPage;
}

const message = (err: unknown) => (err instanceof Error ? err.message : 'Loading the feed failed');
const isAbort = (err: unknown) => err instanceof DOMException && err.name === 'AbortError';

/**
 * Feed data hook: the first page is fetched with an AbortController (aborted on
 * unmount and by StrictMode's double effect), every response is Zod-parsed in
 * fetchPostsPage, and loadMore() follows nextCursor.
 */
export function usePosts({ fetchPage = fetchPostsPage }: UsePostsOptions = {}) {
  const [state, dispatch] = useReducer(feedReducer, initialFeedState);
  const moreRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    fetchPage({ signal: ctrl.signal }).then(
      (page) => dispatch({ type: 'loaded', page, append: false }),
      (err: unknown) => {
        if (!ctrl.signal.aborted && !isAbort(err)) dispatch({ type: 'loadFailed', error: message(err) });
      },
    );
    return () => {
      ctrl.abort();
      moreRef.current?.abort();
    };
  }, [fetchPage]);

  const { nextCursor, loadingMore } = state;
  const loadMore = useCallback(async () => {
    if (!nextCursor || loadingMore) return;
    const ctrl = new AbortController();
    moreRef.current = ctrl;
    dispatch({ type: 'loadMoreStarted' });
    try {
      const page = await fetchPage({ cursor: nextCursor, signal: ctrl.signal });
      dispatch({ type: 'loaded', page, append: true });
    } catch (err) {
      if (!ctrl.signal.aborted && !isAbort(err)) dispatch({ type: 'loadFailed', error: message(err) });
    }
  }, [fetchPage, nextCursor, loadingMore]);

  /** Show a post the server just created (deduplicated by _id). */
  const prepend = useCallback((post: Post) => dispatch({ type: 'prepended', post }), []);

  return { ...state, hasMore: nextCursor !== null, loadMore, prepend };
}
