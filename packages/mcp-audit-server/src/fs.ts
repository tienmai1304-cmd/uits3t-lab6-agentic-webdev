import { readdir, readFile, stat } from 'node:fs/promises';
import { join, relative, resolve, sep } from 'node:path';
import type { SourceFile } from './scanners/index.ts';

const SKIP_DIRS = new Set(['node_modules', 'dist', '.git', 'coverage', 'playwright-report', 'test-results']);
const TEXT_EXT = /\.(ts|tsx|js|jsx|mjs|cjs|json|html|md|ya?ml|toml)$|(^|\/)\.env(\..+)?$/;
const MAX_FILE_BYTES = 512 * 1024;
const MAX_FILES = 5000;

export class OutsideRootError extends Error {}

/**
 * Resolves `dir` against the allowed workspace root and refuses anything that
 * escapes it (../../etc/passwd), so the model cannot read arbitrary paths.
 */
export function resolveInside(root: string, dir: string): string {
  const absRoot = resolve(root);
  const target = resolve(absRoot, dir);
  if (target !== absRoot && !target.startsWith(absRoot + sep)) {
    throw new OutsideRootError(`Path "${dir}" is outside the workspace root`);
  }
  return target;
}

/** Reads text source files under `dir` (read-only, size and count bounded). */
export async function collectFiles(root: string, dir: string): Promise<SourceFile[]> {
  const start = resolveInside(root, dir);
  const info = await stat(start); // throws ENOENT → handled by the tool as isError
  if (!info.isDirectory()) throw new Error(`"${dir}" is not a directory`);
  const out: SourceFile[] = [];
  async function walk(current: string): Promise<void> {
    if (out.length >= MAX_FILES) return;
    for (const entry of await readdir(current, { withFileTypes: true })) {
      const full = join(current, entry.name);
      if (entry.isDirectory()) {
        if (!SKIP_DIRS.has(entry.name)) await walk(full);
      } else if (entry.isFile() && TEXT_EXT.test(entry.name)) {
        const s = await stat(full);
        if (s.size <= MAX_FILE_BYTES) {
          out.push({ path: relative(resolve(root), full).split(sep).join('/'), content: await readFile(full, 'utf8') });
        }
      }
    }
  }
  await walk(start);
  return out;
}

export async function readGitignore(root: string): Promise<string> {
  try {
    return await readFile(join(resolve(root), '.gitignore'), 'utf8');
  } catch {
    return '';
  }
}

/** Reads one text file inside the workspace root (size-bounded). */
export async function readInside(root: string, file: string): Promise<string> {
  const target = resolveInside(root, file);
  const info = await stat(target);
  if (!info.isFile()) throw new Error(`"${file}" is not a file`);
  if (info.size > MAX_FILE_BYTES) throw new Error(`"${file}" is larger than ${MAX_FILE_BYTES} bytes`);
  return readFile(target, 'utf8');
}
