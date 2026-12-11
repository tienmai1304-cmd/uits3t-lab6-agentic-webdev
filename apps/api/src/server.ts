import { createApp } from './app.js';

const port = Number(process.env.PORT ?? 4000);
// Bind to loopback in development; a reverse proxy fronts it in production.
const host = process.env.HOST ?? '127.0.0.1';

createApp().listen(port, host, () => {
  console.log(`[api] listening on http://${host}:${port}`);
});
