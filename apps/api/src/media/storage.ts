import type { UploadMime } from './policy.js';

export interface PresignedUpload {
  /** Where the browser sends the binary: a raw PUT, or a multipart POST when `fields` is present. */
  uploadUrl: string;
  /** Immutable CDN URL persisted in MongoDB after the upload succeeds. */
  publicUrl: string;
  key: string;
  expiresIn: number;
  /** Headers the client must send with the upload (for a PUT they are signed into the URL). */
  headers: Record<string, string>;
  /** Signed form fields (Cloudinary). The client adds the file as the last field, `file`. */
  fields?: Record<string, string>;
}

/** Any object store that can hand out direct-upload URLs (R2, S3, Cloudinary, local dev bucket). */
export interface StorageDriver {
  readonly name: string;
  presignPut(key: string, mimeType: UploadMime, size: number): Promise<PresignedUpload>;
  /** CDN address of a stored object. Clients send keys, never URLs, so they cannot point at foreign hosts. */
  publicUrl(key: string): string;
}
