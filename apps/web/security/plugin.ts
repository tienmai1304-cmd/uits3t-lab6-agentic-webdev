import { loadEnv, type Plugin, type ResolvedConfig } from 'vite';
import { DEV_BUCKET, HeaderEnv, netlifyHeaders, netlifyRedirects, webHeaders } from './headers.ts';

/** Header settings from the env files Vite itself uses: none when `envDir` is false (demo modes). */
export function readHeaderEnv(config: Pick<ResolvedConfig, 'mode' | 'envDir'>): HeaderEnv {
  return HeaderEnv.parse(loadEnv(config.mode, config.envDir, ''));
}

/**
 * One source for the security headers: written to dist/_headers for the host, and sent by
 * `vite preview` so that e2e tests and Lighthouse run under the production policy.
 * The dev server is left alone, because hot reload needs inline scripts.
 */
export function securityHeadersPlugin(): Plugin {
  let env: HeaderEnv = HeaderEnv.parse({});
  return {
    name: 's3t-security-headers',
    configResolved(config) {
      env = readHeaderEnv(config);
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: '_headers', source: netlifyHeaders(env) });
      this.emitFile({ type: 'asset', fileName: '_redirects', source: netlifyRedirects(env) });
    },
    configurePreviewServer(server) {
      const local = { ...env, UPLOAD_ORIGIN: env.UPLOAD_ORIGIN ?? DEV_BUCKET, MEDIA_ORIGIN: env.MEDIA_ORIGIN ?? DEV_BUCKET };
      const headers = Object.entries(webHeaders(local));
      server.middlewares.use((_req, res, next) => {
        for (const [name, value] of headers) res.setHeader(name, value);
        next();
      });
    },
  };
}
