import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client, InMemoryTransport } from '@modelcontextprotocol/client';
import { applyPatch } from 'diff';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { auditWcagButtons } from '../scanners/index.ts';
import { createAuditServer } from '../server.ts';
import { inferLabel, PatchError, proposeA11yPatch } from './proposeA11yPatch.ts';

const LEGACY = [
  'export function LegacyPost({ like }: { like: () => void }) {',
  '  return (',
  '    <div className="post__option" role="presentation" tabIndex={0} onClick={() => like()}>',
  '      <span>Like</span>',
  '      <div className="inner">nested</div>',
  '    </div>',
  '  );',
  '}',
  '',
].join('\n');

const ICONS = [
  'export function Toolbar({ handleDelete }: { handleDelete: () => void }) {',
  '  const [liked, setLiked] = useState(false);',
  '  return (',
  '    <>',
  '      <button type="button" onClick={handleDelete}><TrashIcon /></button>',
  '      <button type="button" className="icon-close" onClick={() => close()}><svg aria-hidden="true" /></button>',
  '      <button type="button" onClick={() => setLiked((v) => !v)}>♥</button>',
  '      <a href="/post/1"><img src="/x.png" /></a>',
  '    </>',
  '  );',
  '}',
  '',
].join('\n');

/** Apply the proposed diff and re-run the static audit on the result. */
const applied = (before: string, diff: string) => {
  const after = applyPatch(before, diff);
  if (after === false) throw new Error('diff did not apply');
  return after;
};

describe('proposeA11yPatch: div onClick → button', () => {
  const patch = proposeA11yPatch('src/LegacyPost.tsx', LEGACY, { rule: 'clickable-non-button', line: 3 });

  it('returns a unified diff with file headers and a hunk', () => {
    expect(patch.diff).toMatch(/^--- a\/src\/LegacyPost\.tsx\n\+\+\+ b\/src\/LegacyPost\.tsx\n@@ -\d+,\d+ \+\d+,\d+ @@/);
    expect(patch.diff).toContain('-    <div className="post__option" role="presentation" tabIndex={0} onClick={() => like()}>');
    expect(patch.diff).toContain('+    <button type="button" className="post__option" onClick={() => like()}>');
    expect(patch.line).toBe(3);
  });

  it('closes the right element (nested <div> untouched) and drops role/tabIndex', () => {
    const after = applied(LEGACY, patch.diff);
    expect(after).toContain('      <div className="inner">nested</div>\n    </button>');
    expect(after).not.toMatch(/tabIndex|role=/);
    expect(auditWcagButtons([{ path: 'x.tsx', content: after }])).toEqual([]);
  });

  it('warns when the children are block elements', () => {
    expect(patch.description).toMatch(/phrasing content/);
  });
});

describe('proposeA11yPatch: icon button gets aria-label', () => {
  it('infers the name from the handler (handleDelete → "Delete")', () => {
    const patch = proposeA11yPatch('src/Toolbar.tsx', ICONS, { rule: 'icon-button-without-label', line: 5 });
    expect(patch.diff).toContain('+      <button aria-label="Delete" type="button" onClick={handleDelete}><TrashIcon /></button>');
  });

  it('infers the name from an icon class (icon-close → "Close")', () => {
    const patch = proposeA11yPatch('src/Toolbar.tsx', ICONS, { rule: 'icon-button-without-label', line: 6 });
    expect(patch.diff).toContain('aria-label="Close"');
  });

  it('uses violation.label when given (live-route finding without a line → first unnamed button)', () => {
    const patch = proposeA11yPatch('src/Toolbar.tsx', ICONS, { rule: 'button-name', label: 'Delete post' });
    expect(patch.line).toBe(5);
    const after = applied(ICONS, patch.diff);
    expect(after).toContain('<button aria-label="Delete post" type="button" onClick={handleDelete}>');
  });

  it('asks for a label instead of inventing one', () => {
    const src = '<button type="button" onClick={() => setOpen(true)}><svg /></button>\n';
    expect(() => proposeA11yPatch('a.tsx', src, { rule: 'icon-button-without-label' })).toThrow(/pass violation\.label/);
  });
});

describe('proposeA11yPatch: other rules', () => {
  it('adds aria-pressed from the setter for toggles', () => {
    const patch = proposeA11yPatch('src/Toolbar.tsx', ICONS, { rule: 'toggle-without-aria-pressed', line: 7 });
    expect(patch.diff).toContain('+      <button aria-pressed={liked} type="button" onClick={() => setLiked((v) => !v)}>♥</button>');
  });

  it('names an empty link and gives the image an alt', () => {
    const link = proposeA11yPatch('src/Toolbar.tsx', ICONS, { rule: 'link-name', label: 'Open post 1' });
    expect(link.diff).toContain('<a aria-label="Open post 1" href="/post/1">');
    const img = proposeA11yPatch('src/Toolbar.tsx', ICONS, { rule: 'image-name' });
    expect(img.diff).toContain('<img alt="" src="/x.png" />');
  });

  it('refuses when the line has no matching element', () => {
    expect(() => proposeA11yPatch('src/Toolbar.tsx', ICONS, { rule: 'clickable-non-button', line: 5 })).toThrow(PatchError);
  });

  it('inferLabel ignores state setters', () => {
    expect(inferLabel('onClick={() => setOpen(true)}', '')).toBeNull();
    expect(inferLabel('title="Remove"', '')).toBe('Remove');
  });
});

describe('propose_a11y_patch over MCP (never writes)', () => {
  let root: string;
  let client: Client;
  beforeEach(async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    root = mkdtempSync(join(tmpdir(), 'propose-'));
    writeFileSync(join(root, 'LegacyPost.tsx'), LEGACY);
    client = new Client({ name: 'test-host', version: '1.0.0' });
    const [c, s] = InMemoryTransport.createLinkedPair();
    await Promise.all([createAuditServer(root).connect(s), client.connect(c)]);
  });
  afterEach(async () => {
    await client.close();
    vi.restoreAllMocks();
  });

  it('is annotated as mutating (readOnlyHint false) and returns the diff as structuredContent', async () => {
    const tool = (await client.listTools()).tools.find((t) => t.name === 'propose_a11y_patch');
    expect(tool?.annotations?.readOnlyHint).toBe(false);
    const res = await client.callTool({ name: 'propose_a11y_patch', arguments: { file: 'LegacyPost.tsx', violation: { rule: 'clickable-non-button', line: 3 } } });
    expect(res.isError).toBeFalsy();
    expect(res.structuredContent).toMatchObject({ file: 'LegacyPost.tsx', applied: false, diff: expect.stringContaining('+++ b/LegacyPost.tsx') });
    expect(readFileSync(join(root, 'LegacyPost.tsx'), 'utf8')).toBe(LEGACY);
  });

  it('refuses files outside the workspace and reports unmatched violations as isError', async () => {
    const escape = await client.callTool({ name: 'propose_a11y_patch', arguments: { file: '../outside.tsx', violation: { rule: 'link-name' } } });
    expect((escape.content as { text: string }[])[0]?.text).toMatch(/outside the workspace root/);
    const none = await client.callTool({ name: 'propose_a11y_patch', arguments: { file: 'LegacyPost.tsx', violation: { rule: 'image-name' } } });
    expect(none.isError).toBe(true);
    expect((none.content as { text: string }[])[0]?.text).toMatch(/^No patch:/);
  });
});
