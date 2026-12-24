/**
 * The production build on http://localhost:4173 together with the API on :4000, for
 * Lighthouse CI and the CSP tests. Run `npm run build` first. An API that already
 * runs is reused. Both children stop with this process.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

const API = 'http://127.0.0.1:4000/api/health';
const children: ChildProcess[] = [];

function start(args: string[], cwd: string, env: NodeJS.ProcessEnv = {}) {
  const child = spawn(process.execPath, args, { cwd, env: { ...process.env, ...env }, stdio: 'inherit' });
  children.push(child);
  child.once('exit', (code) => stop(code ?? 1));
}

let stopping = false;
function stop(code: number) {
  if (stopping) return;
  stopping = true;
  for (const child of children) child.kill();
  process.exitCode = code;
}
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => stop(0));

const apiReady = async () => (await fetch(API).catch(() => null))?.ok ?? false;

if (!(await apiReady())) {
  start(['--import', 'tsx', 'src/server.ts'], 'apps/api', { ALLOW_DEMO_AUTH: 'true' });
  const deadline = Date.now() + 60_000;
  while (!stopping && !(await apiReady())) {
    if (Date.now() > deadline) throw new Error('The API did not start within 60 seconds');
    await sleep(250);
  }
}
// Demo mode, like `npm run build:demo`: the preview headers ignore the .env files too.
if (!stopping) start(['../../node_modules/vite/bin/vite.js', 'preview', '--mode', 'demo', '--port', '4173', '--strictPort'], 'apps/web');
