import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseA11ySnapshot, parseNodes } from './parseA11ySnapshot.ts';

/** Snapshots recorded with Playwright 1.66 `locator('body').ariaSnapshot()` (fixtures/a11y/*.snapshot.yml). */
const recorded = (name: string) => readFileSync(new URL(`../../fixtures/a11y/${name}.snapshot.yml`, import.meta.url), 'utf8');

describe('parseA11ySnapshot on recorded snapshots', () => {
  it('broken.html: unnamed links/button, unlabelled inputs and an h1 → h3 jump', () => {
    const report = parseA11ySnapshot(recorded('broken'));
    expect(report.violations.map((v) => [v.rule, v.role, v.path])).toEqual([
      ['link-name', 'link', 'banner'],
      ['heading-order', 'heading', 'main'],
      ['button-name', 'button', 'main > article'],
      ['link-name', 'link', 'main > article'],
      ['input-name', 'textbox', 'main'],
      ['input-name', 'checkbox', 'main'],
      ['input-name', 'combobox', 'main'],
    ]);
    expect(report.violationCount).toBe(7);
    expect(report.violations[1]).toMatchObject({ message: 'Heading level jumps from h1 to h3; use h2.', wcag: '1.3.1' });
  });

  it('a file input wrapped in its <label> is named ("button \\"Image\\"") and not flagged', () => {
    const nodes = parseNodes(recorded('broken'));
    expect(nodes.find((n) => n.role === 'button' && n.name === 'Image')).toBeDefined();
  });

  it('clean.html has zero violations', () => {
    const report = parseA11ySnapshot(recorded('clean'));
    expect(report.violations).toEqual([]);
    expect(report.stats).toEqual({ buttons: 3, links: 1, inputs: 1, headings: 3 });
  });

  it('the real app routes (/exercises/0-2 feed, /homework/1 sign-in gate) have zero violations', () => {
    for (const name of ['app-ex02-feed', 'app-hw1-gate']) {
      const report = parseA11ySnapshot(recorded(name));
      expect(report.violations, name).toEqual([]);
      expect(report.stats.buttons, name).toBeGreaterThan(3);
    }
  });
});

describe('parseNodes', () => {
  it('reads names with escaped quotes, attributes, inline text and nesting', () => {
    const nodes = parseNodes(
      [
        '- main:',
        '  - region "Evidence feed":',
        '    - heading "Say \\"hi\\"" [level=2]',
        '    - button "Verify evidence" [pressed] [ref=e10] [cursor=pointer]',
        '    - button "Close dialog": ×',
        '    - paragraph: Timeline of the round',
        '    - link "Open":',
        '      - /url: /post/1',
      ].join('\n'),
    );
    expect(nodes.map((n) => n.role)).toEqual(['main', 'region', 'heading', 'button', 'button', 'paragraph', 'link']);
    expect(nodes[2]).toMatchObject({ name: 'Say "hi"', attrs: { level: '2' }, path: 'main > region "Evidence feed"' });
    expect(nodes[3]?.attrs).toEqual({ pressed: true, ref: 'e10', cursor: 'pointer' });
    expect(nodes[4]).toMatchObject({ name: 'Close dialog', text: '×' });
    expect(nodes[5]).toMatchObject({ name: null, text: 'Timeline of the round' });
  });

  it('handles Playwright MCP browser_snapshot output with [ref] attributes', () => {
    const report = parseA11ySnapshot(['- generic [ref=e2]:', '  - button [ref=e11]', '  - textbox "Caption" [ref=e12]', '  - img [ref=e13]'].join('\n'));
    expect(report.violations.map((v) => v.rule)).toEqual(['button-name', 'image-name']);
  });

  it('only flags heading jumps going deeper, not going back up, and ignores the first level', () => {
    const snap = ['- heading "A" [level=2]', '- heading "B" [level=3]', '- heading "C" [level=1]', '- heading "D" [level=2]', '- heading "E" [level=4]'].join('\n');
    expect(parseA11ySnapshot(snap).violations.map((v) => v.snippet)).toEqual(['heading "E" […]']);
  });

  it('returns an empty report for empty input', () => {
    expect(parseA11ySnapshot('')).toMatchObject({ violationCount: 0, nodes: [] });
  });
});
