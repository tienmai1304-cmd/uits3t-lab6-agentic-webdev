import { z } from 'zod';

/** Server-only env. Storage secrets live here and never in VITE_* client vars. */
const ServerEnvSchema = z.object({
  PORT: z.coerce.number().default(4000),
  PUBLIC_API_URL: z.url().default('http://127.0.0.1:4000'),
  CORS_ORIGINS: z.string().default('http://localhost:5173'),
  MONGODB_URI: z.string().optional(),
  R2_BUCKET: z.string().optional(),
  R2_ENDPOINT: z.url().optional(),
  R2_ACCESS_KEY_ID: z.string().optional(),
  R2_SECRET_ACCESS_KEY: z.string().optional(),
  CDN_BASE_URL: z.url().optional(),
  FIREBASE_PROJECT_ID: z.string().optional(),
  ALLOW_DEMO_AUTH: z.enum(['true', 'false']).default('true'),
});

export type ServerEnv = z.infer<typeof ServerEnvSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): ServerEnv {
  return ServerEnvSchema.parse(source);
}
