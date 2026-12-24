import type { Post } from '../../types/post';
import type { CardReactions } from './EvidencePostCard';
import { hasReacted } from './feedReducer';
import type { useReactions } from './useReactions';

/** Like and verify state of one card for the signed-in user. */
export function cardReactions(post: Post, uid: string, toggle: ReturnType<typeof useReactions>['toggle']): CardReactions {
  return {
    liked: hasReacted(post, 'like', uid),
    verified: hasReacted(post, 'verify', uid),
    likeCount: post.likedBy?.length ?? 0,
    verifyCount: post.verifiedBy?.length ?? 0,
    onToggle: (reaction) => void toggle(post, reaction),
  };
}
