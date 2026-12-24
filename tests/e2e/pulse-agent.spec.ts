import { expect, test, type Page } from '@playwright/test';
import { axeViolations, SEED_ID, signIn } from './pulse.helpers';

interface ToolReply {
  isError: boolean;
  structuredContent: { ok: boolean; message: string; petitionCount?: number };
}
interface FakeTool {
  name: string;
  execute: (input: object, client: object) => Promise<ToolReply>;
}
interface AgentWindow extends Window {
  agentTools: Map<string, FakeTool>;
  interactions: number;
}

/** `navigator.modelContext` as the lab contract describes it. No stable browser ships the API yet. */
async function installModelContext(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as AgentWindow;
    w.agentTools = new Map();
    w.interactions = 0;
    // Chrome can already expose its own experimental surface: hide it so the test is the same everywhere.
    Object.defineProperty(document, 'modelContext', { value: undefined, configurable: true });
    Object.defineProperty(navigator, 'modelContext', {
      configurable: true,
      value: {
        async registerTool(tool: FakeTool, options: { signal: AbortSignal }) {
          if (w.agentTools.has(tool.name)) throw new DOMException('duplicate tool', 'InvalidStateError');
          w.agentTools.set(tool.name, tool);
          options.signal.addEventListener('abort', () => w.agentTools.delete(tool.name));
        },
      },
    });
  });
}

const toolNames = (page: Page) => page.evaluate(() => [...(window as unknown as AgentWindow).agentTools.keys()]);

function callTool(page: Page, name: string, input: object): Promise<ToolReply> {
  return page.evaluate(
    ([tool, args]) => {
      const w = window as unknown as AgentWindow;
      const requestUserInteraction = (callback: () => Promise<unknown>) => {
        w.interactions++;
        return callback();
      };
      return w.agentTools.get(tool)!.execute(args, { requestUserInteraction });
    },
    [name, input] as const,
  );
}

test.beforeEach(({ page }) => installModelContext(page));

test('tools exist only while Pulse is open', async ({ page }) => {
  await page.goto('/pulse');
  await expect.poll(() => toolNames(page)).toEqual(['open_dossier', 'sign_petition', 'summarize_streak']);
  await page.getByRole('navigation', { name: 'Pulse' }).getByRole('link', { name: 'Man Dan FC' }).click();
  await expect(page).toHaveURL(/tracker$/);
  expect(await toolNames(page)).toHaveLength(3);
  const streak = await callTool(page, 'summarize_streak', {});
  expect(streak.structuredContent.message).toContain('Man Dan FC');

  // Client-side navigation: the window survives, so this proves the tools were unregistered.
  await page.getByRole('link', { name: 'All lab exercises' }).click();
  await expect.poll(() => toolNames(page)).toEqual([]);
});

test('an agent opens a dossier, and only the person can approve the signature', async ({ page }) => {
  const posts: string[] = [];
  page.on('request', (r) => r.method() === 'POST' && r.url().endsWith('/petition') && posts.push(r.url()));
  await page.goto('/pulse');
  await signIn(page, 'agent_owner');
  await expect.poll(() => toolNames(page)).toHaveLength(3);

  expect((await callTool(page, 'open_dossier', { dossier: SEED_ID })).structuredContent.ok).toBe(true);
  await expect(page.getByRole('heading', { level: 1, name: /Handcam and telemetry comparison/ })).toBeVisible();

  const reply = callTool(page, 'sign_petition', { dossierId: SEED_ID });
  const dialog = page.getByRole('dialog', { name: 'Sign this petition?' });
  await expect(dialog).toBeVisible();
  expect(await axeViolations(page)).toEqual([]);
  expect(posts).toEqual([]);
  await dialog.getByRole('button', { name: 'Sign the petition' }).click();
  expect((await reply).structuredContent.ok).toBe(true);
  expect(posts).toHaveLength(1);
  expect(await page.evaluate(() => (window as unknown as AgentWindow).interactions)).toBe(1);
});

test('Escape means no: nothing is sent and the agent cannot ask again', async ({ page }) => {
  let posts = 0;
  page.on('request', (r) => void (r.method() === 'POST' && r.url().endsWith('/petition') && posts++));
  await page.goto(`/pulse/dossier/${SEED_ID}`);
  await signIn(page, 'agent_refuser');
  const reply = callTool(page, 'sign_petition', { dossierId: SEED_ID });
  const dialog = page.getByRole('dialog', { name: 'Sign this petition?' });
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  expect((await reply).isError).toBe(true);
  const again = await callTool(page, 'sign_petition', { dossierId: SEED_ID });
  expect(again.structuredContent.message).toContain('already declined');
  await expect(dialog).toBeHidden();
  expect(posts).toBe(0);
});

test('signed out: the agent gets the sign-in dialog, not a signature', async ({ page }) => {
  await page.goto(`/pulse/dossier/${SEED_ID}`);
  await expect.poll(() => toolNames(page)).toHaveLength(3);
  expect((await callTool(page, 'sign_petition', { dossierId: SEED_ID })).isError).toBe(true);
  await expect(page.getByRole('dialog', { name: 'Create account' })).toBeVisible();
});

test('llms.txt is served as text, and the public endpoints it lists work', async ({ request }) => {
  const res = await request.get('/llms.txt');
  expect(res.headers()['content-type']).toContain('text/plain');
  const links = [...(await res.text()).matchAll(/\]\((\/api\/[^)]+)\)/g)].map((m) => m[1]!);
  expect(links).toHaveLength(3);
  for (const link of links) expect((await request.get(link)).status(), link).toBe(200);
});
