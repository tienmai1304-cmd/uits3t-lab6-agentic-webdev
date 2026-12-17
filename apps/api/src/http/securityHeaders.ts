import type { RequestHandler } from 'express';

/**
 * The API only returns JSON (and, in development, files from the bucket emulator), so a
 * response that is opened as a page may load and run nothing at all.
 * Browsers ignore HSTS on plain http, so it is safe to send it in development.
 */
export const SECURITY_HEADERS: Readonly<Record<string, string>> = {
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; sandbox",
  'Strict-Transport-Security': 'max-age=63072000; includeSubDomains; preload',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), geolocation=(), microphone=(), payment=(), usb=()',
  // Blocks <script>/<img> embedding by other sites. fetch() is governed by the CORS allowlist instead.
  'Cross-Origin-Resource-Policy': 'same-site',
};

export const securityHeaders: RequestHandler = (_req, res, next) => {
  res.set(SECURITY_HEADERS);
  next();
};
