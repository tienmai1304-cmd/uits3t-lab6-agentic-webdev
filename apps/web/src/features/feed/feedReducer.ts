import type { Post, Reaction } from '../../types/post';
import type { ComposerDraft } from './composerSchema';
import { prependUnique } from './mergeDelta';
import type { PostPage } from './postsApi';

/** A post shown before the server confirmed it (temporary id, local preview image). */
export interface OptimisticPost {
  tempId: string;
  post: Post;
  draft: ComposerDraft;
  /** One id per user action, the same on every retry. */
  clientRequestId?: string | undefined;
  status: 'pending' | 'failed';
  progress: number;
  /** Bucket URL once signed: lets a realtime echo confirm the post before our own response does. */
  mediaUrl?: string | undefined;
  error?: string | undefined;
}

export interface FeedState {
  /** Server-confirmed posts, newest first, unique by _id. */
  posts: Post[];
  /** Optimistic inserts, newest first. Failed ones are rolled back out of the feed. */
  optimistic: OptimisticPost[];
  nextCursor: string | null;
  phase: 'loading' | 'ready' | 'error';
  loadingMore: boolean;
  error: string | null;
}

export type FeedAction =
  | { type: 'loaded'; page: PostPage; append: boolean }
  | { type: 'loadMoreStarted' }
  | { type: 'loadFailed'; error: string }
  | { type: 'optimisticAdded'; tempId: string; post: Post; draft: ComposerDraft; clientRequestId?: string }
  | { type: 'optimisticSigned'; tempId: string; mediaUrl: string }
  | { type: 'optimisticProgress'; tempId: string; progress: number }
  | { type: 'optimisticConfirmed'; tempId: string; post: Post }
  | { type: 'optimisticFailed'; tempId: string; error: string }
  | { type: 'optimisticRetried'; tempId: string }
  | { type: 'optimisticDismissed'; tempId: string }
  | { type: 'remoteInserted'; post: Post }
  | { type: 'remoteHidden'; id: string }
  | { type: 'reactionSet'; id: string; reaction: Reaction; uid: string; on: boolean }
  | { type: 'postReplaced'; post: Post };

export const initialFeedState: FeedState = {
  posts: [],
  optimistic: [],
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

function updateOptimistic(state: FeedState, tempId: string, patch: Partial<OptimisticPost>): FeedState {
  if (!state.optimistic.some((o) => o.tempId === tempId)) return state;
  return { ...state, optimistic: state.optimistic.map((o) => (o.tempId === tempId ? { ...o, ...patch } : o)) };
}

/** Swap a temporary entry for the server post. If the post already arrived (echo first), only drop the temp. */
function confirm(state: FeedState, tempId: string, post: Post): FeedState {
  return {
    ...state,
    optimistic: state.optimistic.filter((o) => o.tempId !== tempId),
    posts: prependUnique(state.posts, post),
  };
}

const FIELD = { like: 'likedBy', verify: 'verifiedBy' } as const;

/** Adds/removes `uid` in a reaction list; used for the optimistic toggle and for its rollback. */
export function withReaction(post: Post, reaction: Reaction, uid: string, on: boolean): Post {
  const field = FIELD[reaction];
  const without = (post[field] ?? []).filter((u) => u !== uid);
  return { ...post, [field]: on ? [...without, uid] : without };
}

export function hasReacted(post: Post, reaction: Reaction, uid: string): boolean {
  return (post[FIELD[reaction]] ?? []).includes(uid);
}

function mapPost(state: FeedState, id: string, fn: (p: Post) => Post): FeedState {
  if (!state.posts.some((p) => p._id === id)) return state;
  return { ...state, posts: state.posts.map((p) => (p._id === id ? fn(p) : p)) };
}

export function feedReducer(state: FeedState, action: FeedAction): FeedState {
  switch (action.type) {
    case 'loaded':
      return {
        ...state,
        posts: action.append
          ? appendUnique(state.posts, action.page.items)
          : // Already here means it arrived while this page was being read, so it is newer.
            [...state.posts.filter((p) => !action.page.items.some((q) => q._id === p._id)), ...appendUnique([], action.page.items)],
        nextCursor: action.page.nextCursor,
        phase: 'ready',
        loadingMore: false,
        error: null,
      };
    case 'loadMoreStarted':
      return { ...state, loadingMore: true, error: null };
    case 'loadFailed':
      return { ...state, phase: state.phase === 'loading' ? 'error' : state.phase, loadingMore: false, error: action.error };
    case 'optimisticAdded':
      if (state.optimistic.some((o) => o.tempId === action.tempId)) return state;
      return {
        ...state,
        optimistic: [
          { tempId: action.tempId, post: action.post, draft: action.draft, clientRequestId: action.clientRequestId, status: 'pending', progress: 0 },
          ...state.optimistic,
        ],
      };
    case 'optimisticSigned':
      return updateOptimistic(state, action.tempId, { mediaUrl: action.mediaUrl });
    case 'optimisticProgress':
      return updateOptimistic(state, action.tempId, { progress: action.progress });
    case 'optimisticConfirmed':
      return confirm(state, action.tempId, action.post);
    case 'optimisticFailed':
      // Rollback: a failed entry leaves the feed and is listed in the error banner instead.
      return updateOptimistic(state, action.tempId, { status: 'failed', error: action.error });
    case 'optimisticRetried':
      return updateOptimistic(state, action.tempId, { status: 'pending', progress: 0, error: undefined, mediaUrl: undefined });
    case 'optimisticDismissed':
      return { ...state, optimistic: state.optimistic.filter((o) => o.tempId !== action.tempId) };
    case 'remoteInserted': {
      if (state.posts.some((p) => p._id === action.post._id)) return state; // duplicate echo
      const id = action.post.clientRequestId;
      const own = id ? state.optimistic.find((o) => o.clientRequestId === id) : undefined;
      // Our own answer is still on its way and will bring this post.
      if (own?.status === 'pending') return state;
      // `own` left: it failed here (a timeout, say), yet the server did store it. Without an id: match the address.
      const mine = own ?? state.optimistic.find((o) => o.status === 'pending' && o.mediaUrl === action.post.mediaUrl);
      return mine ? confirm(state, mine.tempId, action.post) : { ...state, posts: [action.post, ...state.posts] };
    }
    case 'remoteHidden':
      return state.posts.some((p) => p._id === action.id) ? { ...state, posts: state.posts.filter((p) => p._id !== action.id) } : state;
    case 'reactionSet':
      return mapPost(state, action.id, (p) => withReaction(p, action.reaction, action.uid, action.on));
    case 'postReplaced':
      return mapPost(state, action.post._id, () => action.post);
  }
}

export interface FeedView {
  /** What the feed renders: pending optimistic posts on top of confirmed ones. */
  posts: Post[];
  /** tempId → upload progress for the pending cards. */
  pending: ReadonlyMap<string, number>;
  failed: OptimisticPost[];
}

export function selectFeedView(state: FeedState): FeedView {
  const pendingEntries = state.optimistic.filter((o) => o.status === 'pending');
  return {
    posts: [...pendingEntries.map((o) => o.post), ...state.posts],
    pending: new Map(pendingEntries.map((o) => [o.tempId, o.progress])),
    failed: state.optimistic.filter((o) => o.status === 'failed'),
  };
}
