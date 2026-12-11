import { readFile, writeFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';

export interface PatchInput {
  path: string;
  find: string;
  replace: string;
}

export interface PatchResult {
  ok: boolean;
  message: string;
  diff?: string;
}

/** Tiny unified-style preview so the human reviewer sees exactly what changes. */
export function previewDiff(path: string, find: string, replace: string): string {
  const minus = find.split('\n').map((l) => `- ${l}`);
  const plus = replace.split('\n').map((l) => `+ ${l}`);
  return [`--- a/${path}`, `+++ b/${path}`, ...minus, ...plus].join('\n');
}

/**
 * MUTATING: replaces exactly one occurrence of `find` in a file inside `root`.
 * The agent never reaches this without explicit human approval (toolApproval).
 */
export async function applyPatch(root: string, input: PatchInput): Promise<PatchResult> {
  const absRoot = resolve(root);
  const target = resolve(absRoot, input.path);
  if (!target.startsWith(absRoot + sep)) return { ok: false, message: `Refused: ${input.path} is outside the workspace` };
  let source: string;
  try {
    source = await readFile(target, 'utf8');
  } catch {
    return { ok: false, message: `File not found: ${input.path}` };
  }
  const count = source.split(input.find).length - 1;
  if (count !== 1) return { ok: false, message: `Expected exactly 1 match for the search text, found ${count}` };
  await writeFile(target, source.replace(input.find, input.replace));
  return { ok: true, message: `Patched ${input.path}`, diff: previewDiff(input.path, input.find, input.replace) };
}
