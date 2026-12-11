import type { Post } from '../../types/post';

/**
 * Delta merge: prepend an incoming post unless one with the same _id is
 * already present. Returns the same array reference when nothing changed so
 * React can bail out of the re-render.
 */
export function prependUnique(prev: readonly Post[], doc: Post): Post[] {
  return prev.some((p) => p._id === doc._id) ? (prev as Post[]) : [doc, ...prev];
}
