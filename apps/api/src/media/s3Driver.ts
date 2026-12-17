import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { SIGNED_URL_TTL_SECONDS, type UploadMime } from './policy.js';
import type { StorageDriver } from './storage.js';

export interface S3DriverConfig {
  bucket: string;
  /** Public CDN base, e.g. https://media.example.com (R2 custom domain). */
  cdnBaseUrl: string;
  /** R2: https://<account>.r2.cloudflarestorage.com; omit for AWS S3. */
  endpoint?: string;
  region?: string;
  accessKeyId: string;
  secretAccessKey: string;
}

/**
 * Cloudflare R2 / AWS S3 presigned PUT. ContentType and ContentLength are part
 * of the signature, so the browser cannot swap the file type or size after signing.
 */
export function createS3Driver(cfg: S3DriverConfig): StorageDriver {
  const client = new S3Client({
    region: cfg.region ?? 'auto',
    ...(cfg.endpoint ? { endpoint: cfg.endpoint } : {}),
    // The default (WHEN_SUPPORTED) puts the CRC32 of an empty body into presigned URLs.
    requestChecksumCalculation: 'WHEN_REQUIRED',
    credentials: { accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey },
  });
  const publicUrl = (key: string) => `${cfg.cdnBaseUrl.replace(/\/$/, '')}/${key}`;
  return {
    publicUrl,
    name: cfg.endpoint ? 'r2' : 's3',
    async presignPut(key, mimeType: UploadMime, size) {
      const command = new PutObjectCommand({ Bucket: cfg.bucket, Key: key, ContentType: mimeType, ContentLength: size });
      const uploadUrl = await getSignedUrl(client, command, {
        expiresIn: SIGNED_URL_TTL_SECONDS,
        signableHeaders: new Set(['content-type', 'content-length']),
      });
      return {
        uploadUrl,
        publicUrl: publicUrl(key),
        key,
        expiresIn: SIGNED_URL_TTL_SECONDS,
        headers: { 'Content-Type': mimeType },
      };
    },
  };
}
