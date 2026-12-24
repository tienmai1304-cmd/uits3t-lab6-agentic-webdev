import { z } from 'zod';

/** Server-only env. Storage secrets live here and never in VITE_* client vars. */
const ServerEnvSchema = z.object({
  PORT: z.coerce.number().default(4000),
  PUBLIC_API_URL: z.url().default('http://127.0.0.1:4000'),
  /** Dev server and `vite preview`. Set it to the real web origin in production. */
  CORS_ORIGINS: z.string().default('http://localhost:5173,http://localhost:4173'),
  MONGODB_URI: z.string().optional(),
  R2_BUCKET: z.string().optional(),
  R2_ENDPOINT: z.url().optional(),
  R2_ACCESS_KEY_ID: z.string().optional(),
  R2_SECRET_ACCESS_KEY: z.string().optional(),
  CDN_BASE_URL: z.url().optional(),
  CLOUDINARY_CLOUD_NAME: z.string().optional(),
  CLOUDINARY_API_KEY: z.string().optional(),
  CLOUDINARY_API_SECRET: z.string().optional(),
  FIREBASE_PROJECT_ID: z.string().optional(),
  NODE_ENV: z.string().optional(),
  /** Anyone can make up a demo token, so in production this is off unless it is asked for. */
  ALLOW_DEMO_AUTH: z.enum(['true', 'false']).optional(),
  PUSHER_APP_ID: z.string().optional(),
  PUSHER_KEY: z.string().optional(),
  PUSHER_SECRET: z.string().optional(),
  PUSHER_CLUSTER: z.string().optional(),
  /** Comma-separated uids that may mark dossiers as verified and edit any of them. */
  PULSE_MODERATOR_UIDS: z.string().default(''),
  /** Publish petition counters from a MongoDB change stream (needs a replica set) instead of from the route. */
  PULSE_CHANGE_STREAM: z.enum(['true', 'false']).default('false'),
});

export type ServerEnv = z.infer<typeof ServerEnvSchema>;

export function demoAuthAllowed(env: Pick<ServerEnv, 'ALLOW_DEMO_AUTH' | 'NODE_ENV'>): boolean {
  return env.ALLOW_DEMO_AUTH ? env.ALLOW_DEMO_AUTH === 'true' : env.NODE_ENV !== 'production';
}

export function loadEnv(source: NodeJS.ProcessEnv = process.env): ServerEnv {
  return ServerEnvSchema.parse(source);
}

/** Complete Pusher config or null (→ no-op publisher in demo mode). */
export function pusherConfig(env: ServerEnv) {
  const { PUSHER_APP_ID: appId, PUSHER_KEY: key, PUSHER_SECRET: secret, PUSHER_CLUSTER: cluster } = env;
  return appId && key && secret && cluster ? { appId, key, secret, cluster } : null;
}

/** Complete Cloudinary config or null. */
export function cloudinaryConfig(env: ServerEnv) {
  const { CLOUDINARY_CLOUD_NAME: cloudName, CLOUDINARY_API_KEY: apiKey, CLOUDINARY_API_SECRET: apiSecret } = env;
  return cloudName && apiKey && apiSecret ? { cloudName, apiKey, apiSecret } : null;
}

/** "a, b,,c" → ["a", "b", "c"]. */
export function csv(value: string): string[] {
  return value.split(',').map((s) => s.trim()).filter(Boolean);
}
