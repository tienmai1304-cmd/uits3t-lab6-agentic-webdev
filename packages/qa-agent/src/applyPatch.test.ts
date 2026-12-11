import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { applyPatch } from './applyPatch.ts';

function ws(content: string) {
  const root = mkdtempSync(join(tmpdir(), 'patch-'));
  writeFileSync(join(root, 'A.tsx'), content);
  return root;
}

describe('applyPatch', () => {
  it('replaces a single match and returns a diff preview', async () => {
    const root = ws('<div onClick={x}>Like</div>');
    const r = await applyPatch(root, { path: 'A.tsx', find: '<div onClick={x}>Like</div>', replace: '<button type="button" onClick={x}>Like</button>' });
    expect(r.ok).toBe(true);
    expect(r.diff).toContain('+ <button');
    expect(readFileSync(join(root, 'A.tsx'), 'utf8')).toContain('<button');
  });

  it('refuses ambiguous matches and paths outside the workspace', async () => {
    const root = ws('a a');
    expect((await applyPatch(root, { path: 'A.tsx', find: 'a', replace: 'b' })).message).toMatch(/found 2/);
    expect((await applyPatch(root, { path: '../../etc/passwd', find: 'root', replace: 'x' })).message).toMatch(/outside/);
    expect((await applyPatch(root, { path: 'Missing.tsx', find: 'a', replace: 'b' })).ok).toBe(false);
  });
});
