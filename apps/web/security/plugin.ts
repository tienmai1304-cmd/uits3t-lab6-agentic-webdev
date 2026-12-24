import { loadEnv, type Plugin } from 'vite';
import { DEV_BUCKET, HeaderEnv, netlifyHeaders, netlifyRedirects, webHeaders } from './headers.ts';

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
      env = HeaderEnv.parse(loadEnv(config.mode, config.envDir || config.root, ''));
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
