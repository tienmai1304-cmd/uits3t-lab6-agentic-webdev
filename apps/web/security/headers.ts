import { z } from 'zod';

const Origin = z
  .url({ protocol: /^https?$/ })
  .transform((url) => new URL(url).origin)
  .optional()
  .or(z.literal('').transform(() => undefined));

/** Build-time settings. The first three are not VITE_* on purpose: they only shape headers, never the bundle. */
export const HeaderEnv = z.object({
  /** Where /api/* is proxied to in production. */
  API_ORIGIN: Origin,
  /** Receives the presigned PUT: the R2_ENDPOINT of the API. */
  UPLOAD_ORIGIN: Origin,
  /** Serves uploaded media: the CDN_BASE_URL of the API. */
  MEDIA_ORIGIN: Origin,
  VITE_FIREBASE_API_KEY: z.string().optional(),
  VITE_PUSHER_KEY: z.string().optional(),
  VITE_PUSHER_CLUSTER: z.string().regex(/^[a-z0-9-]*$/, 'A Pusher cluster looks like "ap1"').optional(),
  VITE_SENTRY_DSN: Origin,
});
export type HeaderEnv = z.infer<typeof HeaderEnv>;

/** The bucket emulator of apps/api, used by `vite preview` when no real bucket is configured. */
export const DEV_BUCKET = 'http://127.0.0.1:4000';

/** Content-Security-Policy with only the third parties that are configured for this build. */
export function buildCsp(env: HeaderEnv): string {
  const media = env.MEDIA_ORIGIN ? [env.MEDIA_ORIGIN] : [];
  const connect = [
    ...(env.UPLOAD_ORIGIN ? [env.UPLOAD_ORIGIN] : []),
    ...(env.VITE_FIREBASE_API_KEY ? ['https://identitytoolkit.googleapis.com', 'https://securetoken.googleapis.com'] : []),
    ...(env.VITE_PUSHER_KEY && env.VITE_PUSHER_CLUSTER
      ? [`wss://ws-${env.VITE_PUSHER_CLUSTER}.pusher.com`, `https://sockjs-${env.VITE_PUSHER_CLUSTER}.pusher.com`]
      : []),
    ...(env.VITE_SENTRY_DSN ? [env.VITE_SENTRY_DSN] : []),
  ];
  const directives: Record<string, string[]> = {
    'default-src': ["'none'"],
    'script-src': ["'self'"],
    'style-src': ["'self'"],
    'font-src': ["'self'", 'data:'],
    // blob: previews of a file that is still uploading; data: generated posters and caption tracks.
    'img-src': ["'self'", 'data:', 'blob:', ...media],
    'media-src': ["'self'", 'data:', 'blob:', ...media],
    'connect-src': ["'self'", ...new Set(connect)],
    'manifest-src': ["'self'"],
    'base-uri': ["'none'"],
    'form-action': ["'self'"],
    'frame-ancestors': ["'none'"],
  };
  return Object.entries(directives)
    .map(([name, values]) => `${name} ${values.join(' ')}`)
    .join('; ');
}

export function webHeaders(env: HeaderEnv): Record<string, string> {
  return {
    'Content-Security-Policy': buildCsp(env),
    'Strict-Transport-Security': 'max-age=63072000; includeSubDomains; preload',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), geolocation=(), microphone=(), payment=(), usb=()',
    'Cross-Origin-Opener-Policy': 'same-origin',
  };
}

/** Netlify `_headers` file. Hashed assets never change, so they may be cached for good. */
export function netlifyHeaders(env: HeaderEnv): string {
  const lines = Object.entries(webHeaders(env)).map(([name, value]) => `  ${name}: ${value}`);
  return ['/*', ...lines, '/assets/*', '  Cache-Control: public, max-age=31536000, immutable', ''].join('\n');
}

/** Netlify `_redirects` file: the API first, then the single-page fallback. */
export function netlifyRedirects(env: HeaderEnv): string {
  const api = env.API_ORIGIN ? [`/api/*  ${env.API_ORIGIN}/api/:splat  200`] : [];
  return [...api, '/*  /index.html  200', ''].join('\n');
}
