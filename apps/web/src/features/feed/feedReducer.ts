import type { Post } from '../../types/post';
import { prependUnique } from './mergeDelta';
import type { PostPage } from './postsApi';

export interface FeedState {
  posts: Post[];
  nextCursor: string | null;
  phase: 'loading' | 'ready' | 'error';
  loadingMore: boolean;
  error: string | null;
}

export type FeedAction =
  | { type: 'loaded'; page: PostPage; append: boolean }
  | { type: 'prepended'; post: Post }
  | { type: 'loadMoreStarted' }
  | { type: 'loadFailed'; error: string };

export const initialFeedState: FeedState = {
  posts: [],
  nextCursor: null,
  phase: 'loading',
  loadingMore: false,
  error: null,
};

/** Appends without duplicating _ids (a post may already be on screen from a realtime push). */
function appendUnique(prev: readonly Post[], next: readonly Post[]): Post[] {
  const seen = new Set(prev.map((p) => p._id));
  return [...prev, ...next.filter((p) => !seen.has(p._id))];
}

export function feedReducer(state: FeedState, action: FeedAction): FeedState {
  switch (action.type) {
    case 'loaded':
      return {
        ...state,
        posts: action.append ? appendUnique(state.posts, action.page.items) : appendUnique([], action.page.items),
        nextCursor: action.page.nextCursor,
        phase: 'ready',
        loadingMore: false,
        error: null,
      };
    case 'prepended': {
      const posts = prependUnique(state.posts, action.post);
      return posts === state.posts ? state : { ...state, posts };
    }
    case 'loadMoreStarted':
      return { ...state, loadingMore: true, error: null };
    case 'loadFailed':
      return { ...state, phase: state.phase === 'loading' ? 'error' : state.phase, loadingMore: false, error: action.error };
  }
}
