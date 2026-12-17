import { afterEach, expect, it, vi } from 'vitest';
import main from '../main.tsx?raw';

afterEach(() => vi.unstubAllGlobals());

it('is the first import of the app, before any schema is parsed', () => {
  expect(main).toMatch(/^import '\.\/lib\/zodSetup';/);
});

it('Zod parses objects without trying to compile code', async () => {
  await import('./zodSetup');
  const { z } = await import('zod');
  const compile = vi.fn();
  vi.stubGlobal('Function', compile);
  expect(z.object({ a: z.string() }).parse({ a: 'x' })).toEqual({ a: 'x' });
  expect(compile).not.toHaveBeenCalled();
});
