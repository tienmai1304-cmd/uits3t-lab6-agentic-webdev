import { chromium, type Browser } from 'playwright';
import { parseA11ySnapshot, type A11yReport } from './parseA11ySnapshot.ts';

/** Only the developer's own machine may be audited: no SSRF into the network or the internet. */
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

export class UrlNotAllowedError extends Error {}

export function assertLocalUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new UrlNotAllowedError(`"${raw}" is not a valid URL`);
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new UrlNotAllowedError(`Only http(s) URLs are allowed, got ${url.protocol}`);
  if (url.username || url.password) throw new UrlNotAllowedError('URLs with credentials are not allowed');
  if (!LOCAL_HOSTS.has(url.hostname)) {
    throw new UrlNotAllowedError(`Host "${url.hostname}" is not allowed: use http://localhost:<port> or http://127.0.0.1:<port>`);
  }
  return url;
}

const isLocalRequest = (raw: string) => {
  if (raw.startsWith('data:') || raw.startsWith('blob:')) return true;
  try {
    return LOCAL_HOSTS.has(new URL(raw).hostname);
  } catch {
    return false;
  }
};

export type LaunchBrowser = () => Promise<Browser>;

/**
 * Headless Chromium. MCP_AUDIT_BROWSER_CHANNEL (or PW_CHANNEL) picks a channel
 * explicitly; otherwise the bundled Chromium is used and, when it was never
 * downloaded (`npx playwright install`), an installed Chrome or Edge.
 */
export const defaultLaunch: LaunchBrowser = async () => {
  const channel = process.env.MCP_AUDIT_BROWSER_CHANNEL ?? process.env.PW_CHANNEL;
  if (channel) return chromium.launch({ headless: true, channel });
  try {
    return await chromium.launch({ headless: true });
  } catch (bundledError) {
    if (!/Executable doesn't exist/i.test(String(bundledError))) throw bundledError;
    for (const fallback of ['chrome', 'msedge']) {
      try {
        return await chromium.launch({ headless: true, channel: fallback });
      } catch {
        // try the next installed browser
      }
    }
    throw bundledError;
  }
};

export interface RouteAuditInput {
  url: string;
  /** Wait until this text is visible before snapshotting (code-split routes render late). */
  waitForText?: string | undefined;
  timeoutMs?: number | undefined;
}

export type RouteAudit = Omit<A11yReport, 'nodes'> & {
  url: string;
  finalUrl: string;
  status: number | null;
  title: string;
  blockedRequests: number;
};

/**
 * Opens the route in a fresh headless browser context, waits for the network
 * to settle (and optionally for real content), takes the accessibility tree
 * with `locator('body').ariaSnapshot()` and parses it. Requests to non-local
 * hosts are aborted, redirects off localhost are refused, and the browser is
 * always closed in `finally`.
 */
export async function auditRoute(input: RouteAuditInput, launch: LaunchBrowser = defaultLaunch): Promise<RouteAudit> {
  const url = assertLocalUrl(input.url);
  const timeout = input.timeoutMs ?? 15_000;
  const browser = await launch();
  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    let blockedRequests = 0;
    await page.route('**/*', (route) => {
      if (isLocalRequest(route.request().url())) return route.continue();
      blockedRequests++;
      return route.abort('blockedbyclient');
    });
    const response = await page.goto(url.href, { waitUntil: 'networkidle', timeout });
    assertLocalUrl(page.url());
    if (input.waitForText) await page.getByText(input.waitForText).first().waitFor({ state: 'visible', timeout });
    const snapshot = await page.locator('body').ariaSnapshot({ timeout });
    const { violationCount, violations, stats } = parseA11ySnapshot(snapshot);
    return {
      url: url.href,
      finalUrl: page.url(),
      status: response?.status() ?? null,
      title: await page.title(),
      blockedRequests,
      violationCount,
      violations,
      stats,
    };
  } finally {
    await browser.close();
  }
}
