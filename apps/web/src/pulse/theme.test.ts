import { describe, expect, it } from 'vitest';
import baseCss from '../styles/tokens.css?raw';
import themeCss from './styles/theme.css?raw';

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

const light = { ...tokensIn(baseCss, ':root'), ...tokensIn(themeCss, '.pulse') };
const dark = { ...light, ...tokensIn(themeCss, ".pulse[data-theme='dark']") };

/** [foreground, background] pairs used by text in Pulse. */
const TEXT_PAIRS = [
  ['--c-ink', '--c-bg'],
  ['--c-ink', '--c-surface'],
  ['--c-ink', '--c-muted'],
  ['--c-ink', '--c-field'],
  ['--c-ink', '--c-drop-row'],
  ['--c-ink-soft', '--c-bg'],
  ['--c-ink-soft', '--c-surface'],
  ['--c-ink-soft', '--c-muted'],
  ['--c-on-ink', '--c-ink'],
  ['--c-accent-ink', '--c-accent'],
  ['--c-danger', '--c-surface'],
  ['--c-ok', '--c-surface'],
  ['--c-drop-text', '--c-drop-row'],
  ['--c-rise-text', '--c-surface'],
] as const;

describe.each([
  ['light', light],
  ['dark', dark],
] as [string, Tokens][])('%s theme', (_name, tokens) => {
  it.each(TEXT_PAIRS)('%s on %s is at least 4.5:1', (fg, bg) => {
    expect(contrast(tokens[fg]!, tokens[bg]!)).toBeGreaterThanOrEqual(4.5);
  });

  it('control borders are at least 3:1 against the surface', () => {
    expect(contrast(tokens['--c-line']!, tokens['--c-surface']!)).toBeGreaterThanOrEqual(3);
  });
});
