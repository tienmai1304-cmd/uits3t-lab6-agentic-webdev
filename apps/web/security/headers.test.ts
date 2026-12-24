import { describe, expect, it } from 'vitest';
import { buildCsp, HeaderEnv, netlifyHeaders, netlifyRedirects } from './headers';

const full = HeaderEnv.parse({
  API_ORIGIN: 'https://api.example.com/',
  UPLOAD_ORIGIN: 'https://acc.r2.cloudflarestorage.com',
  MEDIA_ORIGIN: 'https://media.example.com/some/path',
  VITE_FIREBASE_API_KEY: 'web-key',
  VITE_PUSHER_KEY: 'app-key',
  VITE_PUSHER_CLUSTER: 'ap1',
  VITE_SENTRY_DSN: 'https://public@o0.ingest.example.com/1',
});
const directive = (csp: string, name: string) => csp.split('; ').find((d) => d.startsWith(`${name} `))?.split(' ').slice(1);

describe('web CSP', () => {
  it('without services it allows this origin only, and never inline code or eval', () => {
    const csp = buildCsp(HeaderEnv.parse({}));
    expect(directive(csp, 'default-src')).toEqual(["'none'"]);
    expect(directive(csp, 'script-src')).toEqual(["'self'"]);
    expect(directive(csp, 'connect-src')).toEqual(["'self'"]);
    expect(csp).not.toMatch(/unsafe-|\*|https?:/);
  });

  it('adds exactly the configured services', () => {
    const csp = buildCsp(full);
    expect(directive(csp, 'connect-src')).toEqual([
      "'self'",
      'https://acc.r2.cloudflarestorage.com',
      'https://identitytoolkit.googleapis.com',
      'https://securetoken.googleapis.com',
      'wss://ws-ap1.pusher.com',
      'https://sockjs-ap1.pusher.com',
      'https://o0.ingest.example.com',
    ]);
    expect(directive(csp, 'media-src')).toContain('https://media.example.com');
    expect(directive(csp, 'script-src')).toEqual(["'self'"]);
    expect(csp).not.toContain('public@');
  });

  it('refuses values that could add their own directives', () => {
    for (const bad of [{ VITE_PUSHER_CLUSTER: 'ap1; script-src *' }, { MEDIA_ORIGIN: 'javascript:alert(1)' }, { API_ORIGIN: 'not a url' }]) {
      expect(HeaderEnv.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
    }
  });
});

describe('Netlify files', () => {
  it('_headers carries the policy for every path', () => {
    const file = netlifyHeaders(full);
    expect(file).toMatch(/^\/\*\n {2}Content-Security-Policy: default-src 'none'/);
    for (const name of ['Strict-Transport-Security', 'X-Content-Type-Options', 'Permissions-Policy']) expect(file).toContain(`  ${name}: `);
  });

  it('_redirects proxies the API before the single-page fallback', () => {
    expect(netlifyRedirects(full)).toBe('/api/*  https://api.example.com/api/:splat  200\n/*  /index.html  200\n');
    expect(netlifyRedirects(HeaderEnv.parse({}))).toBe('/*  /index.html  200\n');
  });
});
