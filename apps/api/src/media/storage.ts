import type { AllowedMime } from './policy.js';

export interface PresignedUpload {
  /** Short-lived URL the browser PUTs the binary to. */
  uploadUrl: string;
  /** Immutable CDN URL persisted in MongoDB after the upload succeeds. */
  publicUrl: string;
  key: string;
  expiresIn: number;
  /** Headers the client must send with the PUT (signed into the URL). */
  headers: Record<string, string>;
}

/** Any object store that can hand out direct-upload URLs (R2, S3, local dev bucket). */
export interface StorageDriver {
  readonly name: string;
  presignPut(key: string, mimeType: AllowedMime, size: number): Promise<PresignedUpload>;
}
