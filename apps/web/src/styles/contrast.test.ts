import { describe, expect, it } from 'vitest';
import tokensCss from './tokens.css?raw';

type Tokens = Record<string, string>;

function tokensIn(css: string, selector: string): Tokens {
  const start = css.indexOf(`${selector} {`);
  if (start === -1) throw new Error(`No ${selector} block`);
  const block = css.slice(start, css.indexOf('}', start));
  return Object.fromEntries([...block.matchAll(/(--c-[\w-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1]!, m[2]!]));
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

const light = tokensIn(tokensCss, "[data-theme='light']");
const dark = { ...light, ...tokensIn(tokensCss, "html:has(.pulse[data-theme='dark'])") };

const sheets = Object.entries(import.meta.glob<string>('../**/*.css', { query: '?raw', import: 'default', eager: true })).filter(
  ([path]) => !path.endsWith('/tokens.css'),
);
const withoutComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '');

/** Every rule that sets a text colour and a background together, read from the style sheets. */
const RULE_PAIRS = sheets.flatMap(([path, css]) =>
  [...withoutComments(css).matchAll(/([^{}]+)\{([^{}]*)\}/g)].flatMap(([, selector, body]) => {
    const fg = /(?:^|[;\s])color:\s*var\((--c-[\w-]+)\)/.exec(body!)?.[1];
    const bg = /background(?:-color)?:\s*var\((--c-[\w-]+)\)/.exec(body!)?.[1];
    return fg && bg ? [[`${path} ${selector!.trim()}`, fg, bg] as const] : [];
  }),
);

/** [text, background] pairs that come together by inheritance, with one place where they do. */
const INHERITED_PAIRS = [
  ['--c-ink', '--c-bg'], // Pulse page
  ['--c-ink', '--c-surface'], // frame, cards
  ['--c-ink', '--c-muted'], // .cta, .card--muted, .callout, hovered .nav-link
  ['--c-ink', '--c-field'], // inputs
  ['--c-ink', '--c-drop-row'], // .standings tr.is-drop
  ['--c-ink-soft', '--c-bg'],
  ['--c-ink-soft', '--c-surface'], // .muted
  ['--c-ink-soft', '--c-muted'],
  ['--c-on-ink', '--c-ink'], // .btn
  ['--c-on-invert', '--c-invert'], // links and headings in dark cards
  ['--c-on-invert-soft', '--c-invert'], // footer, .streak-meta, .sim-log
  ['--c-accent', '--c-invert'], // .streak-num, .agent-bar, .diff-add
  ['--c-diff-hunk', '--c-invert'],
  ['--c-diff-del', '--c-invert'],
  ['--c-accent-ink', '--c-accent'], // .tag
  ['--c-danger', '--c-surface'], // .field-error, .badge--bad
  ['--c-ok', '--c-surface'], // .badge--ok
  ['--c-drop-text', '--c-surface'], // .move--down
  ['--c-drop-text', '--c-drop-row'], // .drop-tag
  ['--c-rise-text', '--c-surface'], // .move--up
  ['--c-rise-text', '--c-drop-row'],
] as const;

describe.each([
  ['light', light],
  ['dark', dark],
] as [string, Tokens][])('%s theme', (_name, tokens) => {
  it.each(INHERITED_PAIRS)('%s on %s is at least 4.5:1', (fg, bg) => {
    expect(contrast(tokens[fg]!, tokens[bg]!)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(RULE_PAIRS)('%s: %s on %s is at least 4.5:1', (_rule, fg, bg) => {
    expect(contrast(tokens[fg]!, tokens[bg]!)).toBeGreaterThanOrEqual(4.5);
  });

  it('control borders are at least 3:1 against what is around them', () => {
    for (const bg of ['--c-surface', '--c-bg', '--c-field', '--c-muted']) {
      expect(contrast(tokens['--c-line']!, tokens[bg]!), bg).toBeGreaterThanOrEqual(3);
    }
  });
});

it('finds the rules it is meant to check', () => {
  expect(RULE_PAIRS.length).toBeGreaterThan(15);
  expect(RULE_PAIRS.map(([rule]) => rule).join()).toMatch(/\.site-footer/);
});

it('no style sheet has a colour of its own: a raw value would not follow the theme', () => {
  const raw = sheets.flatMap(([path, css]) => (withoutComments(css).match(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|:\s*(?:white|black)\b/gi) ?? []).map((m) => `${path}: ${m}`));
  expect(raw).toEqual([]);
});
