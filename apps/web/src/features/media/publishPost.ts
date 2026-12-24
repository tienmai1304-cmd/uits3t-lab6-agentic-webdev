import type { Post } from '../../types/post';
import { createPost, requestSignature, type SignResponse } from './mediaApi';
import { uploadWithProgress } from './uploadWithProgress';

export type PublishPhase = 'signing' | 'uploading' | 'saving';

export interface PublishInput {
  file: Blob;
  caption: string;
  username: string;
  clientRequestId?: string | undefined;
}

export interface PublishHooks {
  onPhase?: (phase: PublishPhase) => void;
  onProgress?: (percent: number) => void;
  /** Called once the bucket URL is known (lets the feed match the realtime echo). */
  onSigned?: (signed: SignResponse) => void;
  /** Cancels the upload only: once the post is being saved, leaving the page does not undo it. */
  signal?: AbortSignal;
  /** Also stops the two API calls. Set it when nothing may wait forever and the post has a clientRequestId. */
  deadline?: AbortSignal;
}

/**
 * The whole direct-upload pipeline (Ex 1.1): sign → send the binary straight to
 * storage with progress → POST the JSON metadata. The API never sees the bytes.
 */
export async function publishPost(token: string, input: PublishInput, hooks: PublishHooks = {}): Promise<Post> {
  hooks.onPhase?.('signing');
  const signed = await requestSignature(token, input.file, hooks.deadline);
  hooks.onSigned?.(signed);
  hooks.onPhase?.('uploading');
  hooks.onProgress?.(0);
  await uploadWithProgress(signed.uploadUrl, input.file, signed.headers, (p) => hooks.onProgress?.(p), hooks.signal, signed.fields);
  hooks.onPhase?.('saving');
  return createPost(
    token,
    { caption: input.caption, mediaUrl: signed.publicUrl, username: input.username, clientRequestId: input.clientRequestId },
    hooks.deadline,
  );
}
