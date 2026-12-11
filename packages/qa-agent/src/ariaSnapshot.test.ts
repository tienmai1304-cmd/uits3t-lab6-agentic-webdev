import { describe, expect, it } from 'vitest';
import { auditAriaSnapshot } from './ariaSnapshot.ts';

describe('auditAriaSnapshot', () => {
  it('counts named buttons and flags unnamed interactive nodes', () => {
    const snap = [
      '- article "@mod_team" [ref=e5]:',
      '  - button "Like post" [ref=e9]',
      '  - button "Verify evidence" [pressed] [ref=e10]',
      '  - button [ref=e11]',
      '  - textbox "Caption" [ref=e12]',
      '  - link [ref=e13]',
    ].join('\n');
    const out = auditAriaSnapshot(snap);
    expect(out.buttons).toBe(3);
    expect(out.issues.map((i) => i.problem)).toEqual(['button has no accessible name', 'link has no accessible name']);
  });
});
