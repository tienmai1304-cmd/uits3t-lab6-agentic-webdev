import { z } from 'zod';

/** Server-only env. Storage secrets live here and never in VITE_* client vars. */
const ServerEnvSchema = z.object({
  PORT: z.coerce.number().default(4000),
  /** Render sets 0.0.0.0; locally the API only listens on the loopback interface. */
  HOST: z.string().default('127.0.0.1'),
  PUBLIC_API_URL: z.url().default('http://127.0.0.1:4000'),
  /** Dev server and `vite preview`. Set it to the real web origin in production. */
  CORS_ORIGINS: z.string().default('http://localhost:5173,http://localhost:4173'),
  MONGODB_URI: z.string().optional(),
  /** PostgreSQL for roles and the moderation log. */
  DATABASE_URL: z.string().regex(/^postgres(ql)?:\/\//, 'Must start with postgresql://').optional(),
  /** Shared upload limit. Without it each API process counts by itself. */
  REDIS_URL: z.string().regex(/^rediss?:\/\//, 'Must start with redis:// or rediss://').optional(),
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
  /** The same for new and hidden posts. */
  POSTS_CHANGE_STREAM: z.enum(['true', 'false']).default('false'),
});

export type ServerEnv = z.infer<typeof ServerEnvSchema>;

export function demoAuthAllowed(env: Pick<ServerEnv, 'ALLOW_DEMO_AUTH' | 'NODE_ENV'>): boolean {
  return env.ALLOW_DEMO_AUTH ? env.ALLOW_DEMO_AUTH === 'true' : env.NODE_ENV !== 'production';
}

/**
 * `KEY=` or `KEY=   ` means "not set": the key is dropped before validation, so its default
 * applies and an optional service stays off instead of failing validation and crashing.
 */
export function withoutBlanks<T extends Record<string, unknown>>(source: T): Partial<T> {
  return Object.fromEntries(Object.entries(source).filter(([, v]) => !(typeof v === 'string' && v.trim() === ''))) as Partial<T>;
}

export function loadEnv(source: NodeJS.ProcessEnv = process.env): ServerEnv {
  return ServerEnvSchema.parse(withoutBlanks(source));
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
