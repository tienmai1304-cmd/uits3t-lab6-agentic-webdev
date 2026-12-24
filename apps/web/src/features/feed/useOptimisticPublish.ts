import { useCallback, useEffect, useRef, type Dispatch } from 'react';
import type { Post } from '../../types/post';
import type { PublishHooks } from '../media/publishPost';
import type { ComposerDraft } from './composerSchema';
import type { FeedAction, OptimisticPost } from './feedReducer';

export type Publish = (draft: ComposerDraft, hooks: PublishHooks, clientRequestId: string | undefined) => Promise<Post>;

interface Author {
  uid: string;
  username: string;
}

/**
 * Optimistic publishing: the post appears at once under a temporary id with a
 * local preview, is replaced by the server post on success, and is rolled back
 * into the failure banner (with Retry) on error. Uploads abort on unmount.
 */
export function useOptimisticPublish(dispatch: Dispatch<FeedAction>, publish: Publish, author: Author) {
  const publishRef = useRef(publish);
  const authorRef = useRef(author);
  const inFlight = useRef(new Set<AbortController>());

  useEffect(() => {
    publishRef.current = publish;
    authorRef.current = author;
  });

  useEffect(() => {
    const controllers = inFlight.current;
    return () => {
      controllers.forEach((c) => c.abort());
      controllers.clear();
    };
  }, []);

  const run = useCallback(
    async (tempId: string, draft: ComposerDraft, preview: string, clientRequestId: string | undefined) => {
      const ctrl = new AbortController();
      inFlight.current.add(ctrl);
      try {
        const post = await publishRef.current(
          draft,
          {
            signal: ctrl.signal,
            onSigned: (signed) => dispatch({ type: 'optimisticSigned', tempId, mediaUrl: signed.publicUrl }),
            onProgress: (progress) => dispatch({ type: 'optimisticProgress', tempId, progress }),
          },
          clientRequestId,
        );
        dispatch({ type: 'optimisticConfirmed', tempId, post });
        URL.revokeObjectURL(preview);
      } catch (err) {
        if (ctrl.signal.aborted) return;
        dispatch({ type: 'optimisticFailed', tempId, error: err instanceof Error ? err.message : 'Upload failed' });
      } finally {
        inFlight.current.delete(ctrl);
      }
    },
    [dispatch],
  );

  const submit = useCallback(
    (draft: ComposerDraft) => {
      const clientRequestId = crypto.randomUUID();
      const tempId = `temp-${clientRequestId}`;
      const preview = URL.createObjectURL(draft.file);
      const { uid, username } = authorRef.current;
      const post: Post = { _id: tempId, authorUid: uid, username, caption: draft.caption, mediaUrl: preview, createdAt: new Date().toISOString() };
      dispatch({ type: 'optimisticAdded', tempId, post, draft, clientRequestId });
      void run(tempId, draft, preview, clientRequestId);
    },
    [dispatch, run],
  );

  const retry = useCallback(
    (entry: OptimisticPost) => {
      dispatch({ type: 'optimisticRetried', tempId: entry.tempId });
      void run(entry.tempId, entry.draft, entry.post.mediaUrl, entry.clientRequestId);
    },
    [dispatch, run],
  );

  const dismiss = useCallback(
    (entry: OptimisticPost) => {
      URL.revokeObjectURL(entry.post.mediaUrl);
      dispatch({ type: 'optimisticDismissed', tempId: entry.tempId });
    },
    [dispatch],
  );

  return { submit, retry, dismiss };
}
