import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client, InMemoryTransport } from '@modelcontextprotocol/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAuditServer } from '../server.ts';
import { entropy, looksLikeSecret, scanAstSecrets } from './astSecrets.ts';
import { scanEnvSecrets } from './scanEnvSecrets.ts';

// Fake credentials assembled at runtime so this file never contains a full literal.
const FAKE_TOKEN = ['tok', 'R7x9Qa2LmZ', '84Kd0PwVn3'].join('');
const FAKE_AWS = ['AKIA', 'Z7Q4', 'LM2X', '9PRT', 'K8WD'].join('');

const file = (path: string, content: string) => ({ path, content });

describe('scanAstSecrets (TypeScript compiler API)', () => {
  it('finds secret literals the line regex misses: multi-line, template literals, assignments, class fields', () => {
    const src = [
      `const apiKey =`,
      `  '${FAKE_TOKEN}';`,
      `const cfg = { pusherSecret: \`${FAKE_TOKEN}\` as const };`,
      `client.accessToken = "${FAKE_TOKEN}";`,
      `class Svc { private stripeKey = '${FAKE_TOKEN}'; }`,
      `function connect(authToken = '${FAKE_TOKEN}') {}`,
    ].join('\n');
    const found = scanAstSecrets([file('src/config.ts', src)]);
    const byLine = found.map((f) => [f.line, f.identifier]).sort((a, b) => Number(a[0]) - Number(b[0]));
    expect(byLine).toEqual([
      [1, 'apiKey'],
      [3, 'pusherSecret'],
      [4, 'accessToken'],
      [5, 'stripeKey'],
      [6, 'authToken'],
    ]);
    for (const f of found) expect(f.excerpt).not.toContain(FAKE_TOKEN);
  });

  it('ignores non-credential keys, env lookups, URLs, slugs and placeholders', () => {
    const src = [
      `const storageKey = 'lab6.self-audit.v1';`,
      `const STORAGE_KEY = 'hw1-feed-cache-2026';`,
      `const apiKey = import.meta.env.VITE_FIREBASE_API_KEY;`,
      `const tokenUrl = 'https://oauth2.example.com/token';`,
      `const secret = 'your-secret-here';`,
      `const idempotencyKey = crypto.randomUUID();`,
      `const token = 'demo-token';`,
      `<li key="row-2026-12-01" />;`,
    ].join('\n');
    expect(scanAstSecrets([file('src/app.tsx', src)])).toEqual([]);
  });

  it('scores entropy and secret-likeness sensibly', () => {
    expect(entropy('aaaaaaaa')).toBe(0);
    expect(looksLikeSecret(FAKE_TOKEN)).toBe(true);
    expect(looksLikeSecret('auth-token-storage')).toBe(false);
    expect(looksLikeSecret('short1')).toBe(false);
  });
});

describe('scanEnvSecrets', () => {
  it('flags a .env that .gitignore does not cover as high severity', () => {
    const report = scanEnvSecrets([file('.env', `PUSHER_SECRET=${FAKE_TOKEN}`)], 'node_modules/\n');
    expect(report.envFiles).toEqual([{ path: '.env', gitignored: false }]);
    expect(report.findings).toContainEqual(expect.objectContaining({ kind: 'env-not-gitignored', severity: 'high', path: '.env' }));
    expect(report.leakCount).toBeGreaterThan(0);
  });

  it('treats secrets inside a git-ignored .env as info, the same value in source as high', () => {
    const files = [file('apps/api/.env', `AWS_ACCESS_KEY_ID=${FAKE_AWS}`), file('src/s3.ts', `const id = '${FAKE_AWS}';`)];
    const report = scanEnvSecrets(files, '.env\n.env.*\n!.env.example\n');
    expect(report.findings.find((f) => f.path === 'apps/api/.env')).toMatchObject({ kind: 'secret-in-ignored-env', severity: 'info' });
    expect(report.findings.find((f) => f.path === 'src/s3.ts')).toMatchObject({ kind: 'aws-access-key', severity: 'high' });
    expect(report.leakCount).toBe(1);
  });

  it('never returns an unmasked value', () => {
    const files = [
      file('.env', `GITHUB_TOKEN=ghp_${'a1B2'.repeat(10)}`),
      file('src/a.ts', `export const refreshToken = '${FAKE_TOKEN}';`),
      file('src/b.ts', `const k = '${FAKE_AWS}';`),
    ];
    const json = JSON.stringify(scanEnvSecrets(files, ''));
    expect(json).not.toContain(FAKE_TOKEN);
    expect(json).not.toContain(FAKE_AWS);
    expect(json).not.toContain('a1B2a1B2a1B2');
    expect(json).toMatch(/…/);
  });

  it('does not double-report a line caught by both detectors', () => {
    const report = scanEnvSecrets([file('src/x.ts', `const secretAccessKey = '${FAKE_TOKEN}';`)], '');
    expect(report.findings).toHaveLength(1);
    expect(report.findings[0]?.detector).toBe('regex');
  });
});

describe('scan_env_secrets over MCP', () => {
  let root: string;
  let client: Client;
  beforeEach(async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    root = mkdtempSync(join(tmpdir(), 'scan-secrets-'));
    mkdirSync(join(root, 'src'));
    writeFileSync(join(root, '.env'), `R2_SECRET_ACCESS_KEY=${FAKE_TOKEN}\n`);
    writeFileSync(join(root, 'src', 'pusher.ts'), `export const pusherSecret =\n  '${FAKE_TOKEN}';\n`);
    client = new Client({ name: 'test-host', version: '1.0.0' });
    const [c, s] = InMemoryTransport.createLinkedPair();
    await Promise.all([createAuditServer(root).connect(s), client.connect(c)]);
  });
  afterEach(async () => {
    await client.close();
    vi.restoreAllMocks();
  });

  it('is declared read-only', async () => {
    const tool = (await client.listTools()).tools.find((t) => t.name === 'scan_env_secrets');
    expect(tool?.annotations).toMatchObject({ readOnlyHint: true, destructiveHint: false });
  });

  it('reports the un-ignored .env and the AST-only secret with masked excerpts', async () => {
    const res = await client.callTool({ name: 'scan_env_secrets', arguments: { dir: '.' } });
    expect(res.isError).toBe(true);
    const sc = res.structuredContent as { leakCount: number; findings: { kind: string; path: string; detector: string }[] };
    expect(sc.findings).toContainEqual(expect.objectContaining({ kind: 'env-not-gitignored', path: '.env' }));
    expect(sc.findings).toContainEqual(expect.objectContaining({ kind: 'ast-secret-literal', path: 'src/pusher.ts', detector: 'ast' }));
    expect(JSON.stringify(res)).not.toContain(FAKE_TOKEN);
  });

  it('downgrades the .env once .gitignore covers it', async () => {
    writeFileSync(join(root, '.gitignore'), '.env\n');
    const res = await client.callTool({ name: 'scan_env_secrets', arguments: { dir: '.' } });
    const sc = res.structuredContent as { leakCount: number; envFiles: { gitignored: boolean }[] };
    expect(sc.envFiles).toEqual([{ path: '.env', gitignored: true }]);
    expect(sc.leakCount).toBe(1); // only the source literal remains high
  });
});
