import { expect, test } from '@playwright/test';
import { SEED_ID, signIn } from './pulse.helpers';

/**
 * The same tools through Chrome's own experimental WebMCP, so the adapter is tested
 * against a browser and not only against our fake. Skipped where the flag does nothing.
 */
test.use({ launchOptions: { args: ['--enable-blink-features=WebMCP'] } });

interface NativeContext {
  getTools: () => Promise<{ name: string }[]>;
  executeTool: (tool: { name: string }, input: object) => Promise<unknown>;
}

test('native WebMCP: tools are listed, a read runs, a signature still needs the dialog', async ({ page }) => {
  await page.goto(`/pulse/dossier/${SEED_ID}`);
  const supported = await page.evaluate(
    () => typeof (document as unknown as { modelContext?: Partial<NativeContext> }).modelContext?.executeTool === 'function',
  );
  test.skip(!supported, 'This browser has no experimental document.modelContext');

  const run = (name: string, input: object) =>
    page.evaluate(
      async ([toolName, args]) => {
        const { modelContext } = document as unknown as { modelContext: NativeContext };
        const tool = (await modelContext.getTools()).find((t) => t.name === toolName);
        if (!tool) throw new Error(`${toolName} is not registered`);
        const out = await modelContext.executeTool(tool, args);
        return typeof out === 'string' ? out : JSON.stringify(out);
      },
      [name, input] as const,
    );

  await signIn(page, 'native_agent');
  expect(await run('summarize_streak', {})).toContain('Man Dan FC');

  let posts = 0;
  page.on('request', (r) => void (r.method() === 'POST' && r.url().endsWith('/petition') && posts++));
  const reply = run('sign_petition', { dossierId: SEED_ID });
  const dialog = page.getByRole('dialog', { name: 'Sign this petition?' });
  await expect(dialog).toBeVisible();
  expect(posts).toBe(0);
  await dialog.getByRole('button', { name: 'Do not allow' }).click();
  expect(await reply).toContain('did not approve');
  expect(posts).toBe(0);
});
