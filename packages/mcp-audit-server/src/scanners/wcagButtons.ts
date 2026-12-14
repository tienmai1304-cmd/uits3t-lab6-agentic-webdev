import type { SourceFile } from './envLeaks.ts';

export type WcagRule =
  | 'clickable-non-button'
  | 'button-without-name'
  | 'icon-button-without-label'
  | 'toggle-without-aria-pressed';

export interface WcagFinding {
  rule: WcagRule;
  path: string;
  line: number;
  snippet: string;
  fix: string;
}

const FIX: Record<WcagRule, string> = {
  'clickable-non-button': 'Replace the clickable <div>/<span> with <button type="button"> (keyboard + role for free).',
  'button-without-name': 'Give the <button> visible text or an aria-label.',
  'icon-button-without-label': 'Icon-only button needs aria-label describing the action.',
  'toggle-without-aria-pressed': 'Toggle buttons (like/verify) must expose state via aria-pressed={bool}.',
};

/** Finds the end of a JSX opening tag, skipping `>` inside {expressions} and quotes (e.g. arrow functions). */
export function tagEnd(content: string, from: number): number {
  let depth = 0;
  let quote: string | null = null;
  for (let i = from; i < content.length; i++) {
    const c = content[i]!;
    if (quote) {
      if (c === quote) quote = null;
    } else if (c === '"' || c === "'" || c === '`') quote = c;
    else if (c === '{') depth++;
    else if (c === '}') depth--;
    else if (c === '>' && depth === 0) return i;
  }
  return -1;
}

export interface OpeningTag {
  attrs: string;
  line: number;
  inner: string;
  /** Offset of `<` and of the closing `>` of the opening tag. */
  start: number;
  end: number;
  selfClosing: boolean;
}

/** Collects every JSX opening tag with its starting line (handles multi-line tags). */
export function openingTags(content: string, tag: string): OpeningTag[] {
  const out: OpeningTag[] = [];
  const re = new RegExp(`<${tag}(?=[\\s/>])`, 'g');
  let m: RegExpExecArray | null;
  while ((m = re.exec(content))) {
    const start = m.index + m[0].length;
    const end = tagEnd(content, start);
    if (end === -1) break;
    let attrs = content.slice(start, end);
    const selfClosing = attrs.trimEnd().endsWith('/');
    if (selfClosing) attrs = attrs.trimEnd().slice(0, -1);
    const line = content.slice(0, m.index).split('\n').length;
    let inner = '';
    if (!selfClosing) {
      const close = content.indexOf(`</${tag}>`, end);
      inner = close === -1 ? '' : content.slice(end + 1, close);
    }
    out.push({ attrs, line, inner, start: m.index, end, selfClosing });
    re.lastIndex = end;
  }
  return out;
}

export const hasAttr = (attrs: string, name: string) => new RegExp(`\\b${name}\\s*=`).test(attrs);
const visibleText = (inner: string) =>
  inner
    .replace(/<[^>]+>/g, '')
    .replace(/\{[^}]*\}/g, (expr) => (/['"`]/.test(expr) || /\w/.test(expr) ? 'x' : ''))
    .trim();

/**
 * Static WCAG 2.2 check for interactive elements in JSX/TSX/HTML source.
 * Heuristic by design: it flags patterns for a human or agent to review.
 */
export function auditWcagButtons(files: readonly SourceFile[]): WcagFinding[] {
  const findings: WcagFinding[] = [];
  const push = (rule: WcagRule, path: string, line: number, snippet: string) =>
    findings.push({ rule, path, line, snippet: snippet.replace(/\s+/g, ' ').slice(0, 120), fix: FIX[rule] });

  for (const f of files) {
    if (!/\.(tsx|jsx|html)$/.test(f.path)) continue;
    for (const tag of ['div', 'span', 'li', 'img']) {
      for (const t of openingTags(f.content, tag)) {
        if (hasAttr(t.attrs, 'onClick') && !/role\s*=\s*["']button["']/.test(t.attrs)) {
          push('clickable-non-button', f.path, t.line, `<${tag}${t.attrs}>`);
        }
      }
    }
    for (const t of openingTags(f.content, 'button')) {
      const labelled = hasAttr(t.attrs, 'aria-label') || hasAttr(t.attrs, 'aria-labelledby') || hasAttr(t.attrs, 'title');
      const text = visibleText(t.inner);
      if (!labelled && !text) {
        push(/<(svg|img|i)\b/.test(t.inner) ? 'icon-button-without-label' : 'button-without-name', f.path, t.line, `<button${t.attrs}>`);
      }
      const looksToggle = /set(Liked|Verified|Active|Pressed|Selected)|!\w+\)|\(v\) => !v/.test(t.attrs);
      if (looksToggle && !hasAttr(t.attrs, 'aria-pressed')) {
        push('toggle-without-aria-pressed', f.path, t.line, `<button${t.attrs}>`);
      }
    }
  }
  return findings;
}
