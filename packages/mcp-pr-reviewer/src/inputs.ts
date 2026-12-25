import { readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import type { z } from 'zod';

/** What the CI jobs leave in the input directory. The names are fixed: no tool takes a path. */
export const INPUT_FILES = { diff: 'pr.diff', a11y: 'a11y-snapshots.json', vitals: 'web-vitals.json' } as const;

const MAX_BYTES = 10 * 1024 * 1024;

export async function readInput(dir: string, name: string): Promise<string> {
  const file = join(dir, name);
  const info = await stat(file).catch(() => null);
  if (!info?.isFile()) throw new Error(`${name} is missing: the job that makes it did not finish`);
  if (info.size > MAX_BYTES) throw new Error(`${name} is larger than ${MAX_BYTES / 1024 / 1024} MiB`);
  return readFile(file, 'utf8');
}

/** These files were made while code of the pull request ran, so they are checked like any request. */
export async function readJsonInput<T>(dir: string, name: string, schema: z.ZodType<T>): Promise<T> {
  let json: unknown;
  const text = await readInput(dir, name);
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`${name} is not valid JSON`);
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) throw new Error(`${name} does not have the expected shape`);
  return parsed.data;
}
