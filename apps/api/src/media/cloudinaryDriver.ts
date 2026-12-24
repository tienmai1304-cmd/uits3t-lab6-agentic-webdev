import { v2 as cloudinary } from 'cloudinary';
import { REEL_MIME, type UploadMime } from './policy.js';
import type { StorageDriver } from './storage.js';

export interface CloudinaryConfig {
  cloudName: string;
  apiKey: string;
  /** Signs uploads. Stays on the server: responses carry only the signature. */
  apiSecret: string;
}

/** Cloudinary accepts a signature for one hour after its timestamp. The window is not configurable. */
export const CLOUDINARY_TTL_SECONDS = 3600;

const FORMAT: Record<UploadMime, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  [REEL_MIME]: 'mp4',
};

export function signCloudinaryParams(params: Record<string, string | number>, apiSecret: string): string {
  return cloudinary.utils.api_sign_request(params, apiSecret);
}

const resourceType = (key: string) => (key.endsWith('.mp4') ? 'video' : 'image');
/** Cloudinary keeps the format apart from the id: "evidence/u1/1.png" is stored as "evidence/u1/1". */
const publicId = (key: string) => key.replace(/\.[a-z0-9]+$/, '');

/**
 * Cloudinary signed direct upload. The signature covers the id and the format, so the
 * browser can change neither, and `overwrite=false` makes a replay within the hour harmless.
 * Unlike the R2 driver it cannot bind the size: that is checked before signing, and
 * after that only the limits of the Cloudinary plan apply.
 */
export function createCloudinaryDriver(cfg: CloudinaryConfig, now: () => number = Date.now): StorageDriver {
  const cloud = encodeURIComponent(cfg.cloudName);
  const publicUrl = (key: string) => `https://res.cloudinary.com/${cloud}/${resourceType(key)}/upload/v1/${key}`;
  return {
    name: 'cloudinary',
    publicUrl,
    async presignPut(key, mimeType) {
      const signed = {
        allowed_formats: FORMAT[mimeType],
        overwrite: 'false',
        public_id: publicId(key),
        timestamp: String(Math.floor(now() / 1000)),
      };
      return {
        uploadUrl: `https://api.cloudinary.com/v1_1/${cloud}/${resourceType(key)}/upload`,
        publicUrl: publicUrl(key),
        key,
        expiresIn: CLOUDINARY_TTL_SECONDS,
        headers: {},
        fields: { ...signed, api_key: cfg.apiKey, signature: signCloudinaryParams(signed, cfg.apiSecret) },
      };
    },
  };
}
