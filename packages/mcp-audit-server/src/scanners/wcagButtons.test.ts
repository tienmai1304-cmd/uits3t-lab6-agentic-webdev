import { describe, expect, it } from 'vitest';
import { auditWcagButtons } from './wcagButtons.ts';

const file = (content: string, path = 'Post.tsx') => [{ path, content }];

describe('auditWcagButtons', () => {
  it('flags the legacy clickable <div className="post__option">', () => {
    const out = auditWcagButtons(file(`<div className="post__option"\n  onClick={() => like()}>\n  <p>Like</p>\n</div>`));
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ rule: 'clickable-non-button', line: 1 });
  });

  it('flags icon-only and empty buttons', () => {
    const out = auditWcagButtons(file(`<button onClick={x}><svg /></button>\n<button type="button"></button>`));
    expect(out.map((f) => f.rule)).toEqual(['icon-button-without-label', 'button-without-name']);
  });

  it('flags toggle buttons that do not expose aria-pressed', () => {
    const out = auditWcagButtons(file(`<button onClick={() => setLiked((v) => !v)}>Like</button>`));
    expect(out.map((f) => f.rule)).toEqual(['toggle-without-aria-pressed']);
  });

  it('passes accessible buttons and ignores non-JSX files', () => {
    const good = `<button type="button" aria-pressed={liked} aria-label="Like post" onClick={() => setLiked((v) => !v)}>{label}</button>`;
    expect(auditWcagButtons(file(good))).toEqual([]);
    expect(auditWcagButtons(file('<div onClick={x}>', 'notes.md'))).toEqual([]);
  });
});
