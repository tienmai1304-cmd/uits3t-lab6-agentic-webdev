import { readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Client, InMemoryTransport } from '@modelcontextprotocol/client';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createAuditServer } from '../server.ts';
import { assertLocalUrl, auditRoute, defaultLaunch, type LaunchBrowser } from './auditRoute.ts';

const fixture = (name: string) => readFileSync(new URL(`../../fixtures/a11y/${name}.html`, import.meta.url), 'utf8');

/** CI installs Chromium for this suite (REQUIRE_BROWSER=1); locally it falls back to Chrome/Edge or is skipped. */
const browserAvailable = await defaultLaunch().then(
  async (b) => (await b.close(), true),
  () => false,
);
if (!browserAvailable && process.env.REQUIRE_BROWSER) throw new Error('REQUIRE_BROWSER is set but no Chromium/Chrome/Edge could be launched');

/** Tiny static site on 127.0.0.1:<random>, like `npm run dev` but with planted defects. */
function serveFixtures(): Promise<{ server: Server; base: string }> {
  const pages: Record<string, string> = {
    '/broken': fixture('broken'),
    '/clean': fixture('clean'),
    '/external': '<!doctype html><html lang="en"><title>x</title><main><h1>Hi</h1><img src="https://example.com/track.png" alt="tracker"></main></html>',
    '/lazy':
      '<!doctype html><html lang="en"><title>lazy</title><body><main><p>Loading exercise…</p></main><script>setTimeout(() => { document.querySelector("main").innerHTML = "<h1>Ready</h1><button></button>"; }, 300)</script></body></html>',
  };
  const server = createServer((req, res) => {
    if (req.url === '/redirect') {
      res.writeHead(302, { Location: 'https://example.com/' }).end();
      return;
    }
    const page = pages[req.url ?? ''];
    if (!page) return void res.writeHead(404).end();
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(page);
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, base: `http://127.0.0.1:${(server.address() as AddressInfo).port}` })));
}

describe('assertLocalUrl (allowlist)', () => {
  it.each(['http://localhost:5173/homework/1', 'http://127.0.0.1:4000/', 'http://[::1]:3000/x'])('allows %s', (url) => {
    expect(assertLocalUrl(url).href).toBe(new URL(url).href);
  });

  it.each([
    ['https://example.com', /not allowed/],
    ['http://192.168.1.10:5173', /not allowed/],
    ['http://localhost.evil.com', /not allowed/],
    ['http://user:pw@localhost:5173', /credentials/],
    ['file:///etc/passwd', /Only http/],
    ['not a url', /not a valid URL/],
  ])('refuses %s', (url, error) => {
    expect(() => assertLocalUrl(url)).toThrow(error);
  });
});

describe.runIf(browserAvailable)('audit_wcag_route against a local static fixture', { timeout: 30_000 }, () => {
  let site: Awaited<ReturnType<typeof serveFixtures>>;
  let client: Client;
  const launches: { closed: boolean }[] = [];
  const trackingLaunch: LaunchBrowser = async () => {
    const browser = await defaultLaunch();
    const entry = { closed: false };
    launches.push(entry);
    browser.on('disconnected', () => (entry.closed = true));
    return browser;
  };

  beforeAll(async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    site = await serveFixtures();
    client = new Client({ name: 'test-host', version: '1.0.0' });
    const [c, s] = InMemoryTransport.createLinkedPair();
    await Promise.all([createAuditServer('.', { launchBrowser: trackingLaunch }).connect(s), client.connect(c)]);
  });
  afterAll(async () => {
    await client.close();
    await new Promise((r) => site.server.close(r));
    vi.restoreAllMocks();
  });

  const call = (args: Record<string, unknown>) => client.callTool({ name: 'audit_wcag_route', arguments: args });

  it('is declared read-only with an input schema requiring url', async () => {
    const tool = (await client.listTools()).tools.find((t) => t.name === 'audit_wcag_route');
    expect(tool?.annotations).toMatchObject({ readOnlyHint: true, openWorldHint: false });
    expect(tool?.inputSchema.required).toEqual(['url']);
  });

  it('reports the 7 planted defects as structuredContent { violationCount, violations }', async () => {
    const res = await call({ url: `${site.base}/broken` });
    expect(res.isError).toBe(true);
    const sc = res.structuredContent as { violationCount: number; violations: { rule: string }[]; title: string };
    expect(sc.violationCount).toBe(7);
    expect(sc.violations.map((v) => v.rule).sort()).toEqual(
      ['button-name', 'heading-order', 'input-name', 'input-name', 'input-name', 'link-name', 'link-name'].sort(),
    );
    expect(sc.title).toBe('Broken evidence page (planted a11y defects)');
  });

  it('passes the clean page', async () => {
    const res = await call({ url: `${site.base}/clean` });
    expect(res.isError).toBeFalsy();
    expect(res.structuredContent).toMatchObject({ violationCount: 0, violations: [] });
  });

  it('waitForText avoids auditing a loading placeholder (lazy route)', async () => {
    const res = await call({ url: `${site.base}/lazy`, waitForText: 'Ready' });
    expect(res.structuredContent).toMatchObject({ violationCount: 1, violations: [{ rule: 'button-name' }] });
  });

  it('blocks requests to non-local hosts made by the page', async () => {
    const report = await auditRoute({ url: `${site.base}/external` }, trackingLaunch);
    expect(report.blockedRequests).toBeGreaterThanOrEqual(1);
  });

  it('refuses non-local URLs and redirects off localhost without crashing the server', async () => {
    const remote = await call({ url: 'https://example.com/' });
    expect(remote.isError).toBe(true);
    expect((remote.content as { text: string }[])[0]?.text).toMatch(/^Refused: Host "example.com" is not allowed/);
    const redirect = await call({ url: `${site.base}/redirect` });
    expect(redirect.isError).toBe(true);
  });

  it('closes the browser after every audit, including failures', async () => {
    await call({ url: 'http://127.0.0.1:1/unreachable', timeoutMs: 3000 });
    expect(launches.length).toBeGreaterThanOrEqual(5);
    await vi.waitFor(() => expect(launches.every((l) => l.closed)).toBe(true));
  });
});
