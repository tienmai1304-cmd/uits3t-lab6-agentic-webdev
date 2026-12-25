/**
 * Opens every page of the preview build once and writes what the MCP tools read:
 * `npm run collect -w @lab6/mcp-pr-reviewer -- OUTPUT_DIR`, while `npm run preview:stack` runs.
 * Also keeps the DevTools traces, to open in the Performance panel.
 */
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { defaultLaunch, type LaunchBrowser } from '@lab6/mcp-audit-server/audit-route';
import { z } from 'zod';
import { INPUT_FILES } from '../inputs.ts';
import { log } from '../log.ts';
import type { A11ySnapshots } from '../tools/a11yReport.ts';
import type { VitalsSummary } from '../tools/vitalsReport.ts';
import { traceVitals } from './traceVitals.ts';

const CATEGORIES = ['-*', 'devtools.timeline', 'loading', 'blink.user_timing', 'latencyInfo'];
/** From the audit server, so both packages always use the same Playwright. */
type Browser = Awaited<ReturnType<LaunchBrowser>>;
const base = process.env.INIT_CWD ?? process.cwd();

/** The pages Lighthouse audits too, so there is one list. */
async function pageUrls(): Promise<string[]> {
  const Config = z.object({ ci: z.object({ collect: z.object({ url: z.array(z.url()).min(1) }) }) });
  return Config.parse(JSON.parse(await readFile(join(base, 'lighthouserc.json'), 'utf8'))).ci.collect.url;
}

async function visit(browser: Browser, url: string) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  try {
    const page = await context.newPage();
    await browser.startTracing(page, { categories: CATEGORIES });
    await page.goto(url);
    await page.getByRole('heading', { level: 1 }).first().waitFor();
    await page.getByText(/^(Loading|Checking session)/).first().waitFor({ state: 'hidden' });
    await page.waitForLoadState('networkidle');
    const snapshot = await page.locator('body').ariaSnapshot();
    // One real interaction. A page that starts with a dialog has to let go of it first.
    if (await page.getByRole('dialog').isVisible()) await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Dark theme' }).first().click();
    // The event is written to the trace after the next frame is on screen.
    await page.waitForTimeout(300);
    const trace = await browser.stopTracing();
    return { snapshot, trace, vitals: traceVitals(JSON.parse(trace.toString('utf8')), page.url()) };
  } finally {
    await context.close();
  }
}

const outputDir = process.argv[2];
if (!outputDir) {
  log('Usage: collect OUTPUT_DIR');
  process.exit(2);
}
const out = resolve(base, outputDir);
await mkdir(join(out, 'traces'), { recursive: true });
const snapshots: A11ySnapshots = { pages: [] };
const vitals: VitalsSummary = { pages: [] };
const browser = await defaultLaunch();
try {
  for (const url of await pageUrls()) {
    const route = new URL(url).pathname;
    const result = await visit(browser, url);
    snapshots.pages.push({ route, snapshot: result.snapshot });
    vitals.pages.push({ route, ...result.vitals });
    await writeFile(join(out, 'traces', `${route.slice(1).replaceAll('/', '-') || 'home'}.json`), result.trace);
    log(route, result.vitals);
  }
} finally {
  await browser.close();
}
await writeFile(join(out, INPUT_FILES.a11y), JSON.stringify(snapshots, null, 2));
await writeFile(join(out, INPUT_FILES.vitals), JSON.stringify(vitals, null, 2));
