import { FILE_HEADERS_ONLY, formatPatch, structuredPatch } from 'diff';
import { hasAttr, openingTags, type OpeningTag } from '../scanners/wcagButtons.ts';

/** Static rules (audit_wcag_buttons) and live-route rules (audit_wcag_route) this tool can fix. */
export const PATCHABLE_RULES = [
  'clickable-non-button',
  'button-without-name',
  'icon-button-without-label',
  'toggle-without-aria-pressed',
  'button-name',
  'link-name',
  'input-name',
  'image-name',
] as const;
export type PatchableRule = (typeof PATCHABLE_RULES)[number];

export interface A11yViolationInput {
  rule: PatchableRule;
  /** 1-based line of the offending element (from audit_wcag_buttons); omitted for live-route findings. */
  line?: number | undefined;
  /** Accessible name to add (aria-label / alt). Inferred from handlers, title or class names when omitted. */
  label?: string | undefined;
  /** State expression for aria-pressed, e.g. "liked". Inferred from set<State>(…) when omitted. */
  state?: string | undefined;
}

export interface ProposedPatch {
  file: string;
  rule: PatchableRule;
  line: number;
  description: string;
  /** Unified diff (---/+++/@@). Nothing is written: apply it only after human approval. */
  diff: string;
}

export class PatchError extends Error {}

const TAG_FOR_RULE: Record<PatchableRule, readonly string[]> = {
  'clickable-non-button': ['div', 'span', 'li'],
  'button-without-name': ['button'],
  'icon-button-without-label': ['button'],
  'button-name': ['button'],
  'toggle-without-aria-pressed': ['button'],
  'link-name': ['a', 'Link'],
  'input-name': ['input', 'select', 'textarea'],
  'image-name': ['img'],
};

const text = (inner: string) =>
  inner
    .replace(/<[^>]+>/g, '')
    .replace(/\{[^}]*\}/g, (e) => (/['"`]/.test(e) ? 'x' : ''))
    .trim();
const named = (t: OpeningTag) =>
  hasAttr(t.attrs, 'aria-label') || hasAttr(t.attrs, 'aria-labelledby') || hasAttr(t.attrs, 'title') || text(t.inner) !== '';

/** Does this element actually have the problem the rule describes? */
function matches(rule: PatchableRule, tag: string, t: OpeningTag, content: string): boolean {
  switch (rule) {
    case 'clickable-non-button':
      return hasAttr(t.attrs, 'onClick') && !/role\s*=\s*["']button["']/.test(t.attrs);
    case 'toggle-without-aria-pressed':
      return /set[A-Z]\w*\(\s*\(?\w*\)?\s*=>\s*!|set(Liked|Verified|Active|Pressed|Selected)/.test(t.attrs) && !hasAttr(t.attrs, 'aria-pressed');
    case 'input-name': {
      if (hasAttr(t.attrs, 'aria-label') || hasAttr(t.attrs, 'aria-labelledby') || /type\s*=\s*["'](hidden|submit|button)["']/.test(t.attrs)) return false;
      const id = /\bid\s*=\s*(?:["']([^"']+)["']|\{`?([^}`]+)`?\})/.exec(t.attrs);
      const wrapped = content.lastIndexOf('<label', t.start) > content.lastIndexOf('</label>', t.start);
      return !wrapped && !(id && content.includes(`htmlFor=`) && content.includes(id[1] ?? id[2] ?? '\u0000'));
    }
    case 'image-name':
      return !hasAttr(t.attrs, 'alt');
    default:
      return tag === 'button' || tag === 'a' || tag === 'Link' ? !named(t) : false;
  }
}

function locate(content: string, v: A11yViolationInput): { tag: string; t: OpeningTag } {
  const candidates = TAG_FOR_RULE[v.rule]
    .flatMap((tag) => openingTags(content, tag).map((t) => ({ tag, t })))
    .sort((a, b) => a.t.start - b.t.start);
  const onLine = v.line ? candidates.filter((c) => c.t.line === v.line) : candidates;
  const hit = onLine.find((c) => matches(v.rule, c.tag, c.t, content));
  if (!hit) {
    throw new PatchError(
      v.line
        ? `No <${TAG_FOR_RULE[v.rule].join('|')}> with "${v.rule}" starts on line ${v.line}`
        : `No element with "${v.rule}" found in this file; pass the file that renders it or a line number`,
    );
  }
  return hit;
}

const words = (id: string) =>
  id
    .replace(/^(handle|on|toggle)/, '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[-_]+/g, ' ')
    .trim()
    .toLowerCase();

/** Best-effort accessible name: title attr, handler name, icon class, or nothing (caller must pass `label`). */
export function inferLabel(attrs: string, inner: string): string | null {
  const title = /\btitle\s*=\s*["']([^"']+)["']/.exec(attrs)?.[1];
  if (title) return title;
  const handler = /onClick\s*=\s*\{\s*(?:\(\)\s*=>\s*)?(\w+)\s*[(}]/.exec(attrs)?.[1];
  if (handler && !/^set[A-Z]|^void$/.test(handler)) {
    const w = words(handler);
    if (w) return w[0]!.toUpperCase() + w.slice(1);
  }
  const icon = /(?:icon|i)[-_](\w+)|(\w+)[-_]icon|<(\w+)Icon\b/i.exec(`${attrs} ${inner}`);
  const name = icon?.[1] ?? icon?.[2] ?? icon?.[3];
  return name ? name[0]!.toUpperCase() + words(name).slice(1) : null;
}

function inferState(attrs: string): string | null {
  const setter = /set([A-Z]\w*)\(/.exec(attrs)?.[1];
  return setter ? setter[0]!.toLowerCase() + setter.slice(1) : null;
}

/** Inserts `attr` right after the tag name of the opening tag. */
function addAttr(content: string, tag: string, t: OpeningTag, attr: string): string {
  const at = t.start + 1 + tag.length;
  return content.slice(0, at) + ` ${attr}` + content.slice(at);
}

/** Index of the `</tag>` closing this element, skipping nested elements with the same tag. */
function matchingClose(content: string, tag: string, from: number): number {
  const re = new RegExp(`<${tag}(?=[\\s/>])|</${tag}>`, 'g');
  re.lastIndex = from;
  let depth = 1;
  for (let m = re.exec(content); m; m = re.exec(content)) {
    if (m[0].startsWith('</')) {
      if (--depth === 0) return m.index;
    } else {
      const end = content.indexOf('>', m.index);
      if (content[end - 1] !== '/') depth++;
    }
  }
  return -1;
}

const escapeAttr = (s: string) => s.replace(/"/g, '&quot;');

/**
 * Builds the smallest fix for one violation and returns it as a unified diff.
 * Pure: takes the file content, never touches the disk.
 */
export function proposeA11yPatch(file: string, content: string, v: A11yViolationInput): ProposedPatch {
  const { tag, t } = locate(content, v);
  let after: string;
  let description: string;

  if (v.rule === 'clickable-non-button') {
    const close = t.selfClosing ? -1 : matchingClose(content, tag, t.end + 1);
    if (!t.selfClosing && close === -1) throw new PatchError(`Could not find </${tag}> for the element on line ${t.line}`);
    const attrs = t.attrs.replace(/\s+role\s*=\s*["'][^"']*["']/, '').replace(/\s+tabIndex\s*=\s*\{?-?\d+\}?/, '');
    const open = `<button type="button"${attrs}${t.selfClosing ? ' />' : '>'}`;
    after = t.selfClosing
      ? content.slice(0, t.start) + open + content.slice(t.end + 1)
      : content.slice(0, t.start) + open + content.slice(t.end + 1, close) + '</button>' + content.slice(close + `</${tag}>`.length);
    description = `Replace the clickable <${tag}> with a native <button type="button"> (keyboard focus, Enter/Space and role for free).`;
    if (/<(div|p|h[1-6]|ul|ol|li|section|article|form)\b/.test(t.inner)) {
      description += ' Review: the children contain block elements; a <button> only allows phrasing content (use <span>).';
    }
  } else if (v.rule === 'toggle-without-aria-pressed') {
    const state = v.state ?? inferState(t.attrs);
    if (!state) throw new PatchError('Cannot infer the toggle state; pass violation.state, e.g. "liked"');
    after = addAttr(content, tag, t, `aria-pressed={${state}}`);
    description = `Expose the toggle state with aria-pressed={${state}}.`;
  } else if (v.rule === 'image-name') {
    const alt = v.label ?? '';
    after = addAttr(content, tag, t, `alt="${escapeAttr(alt)}"`);
    description = alt ? `Add alt="${alt}" to the image.` : 'Mark the image as decorative with alt="" (pass violation.label if it conveys content).';
  } else {
    const label = v.label ?? inferLabel(t.attrs, t.inner);
    if (!label) throw new PatchError(`Cannot infer an accessible name for the <${tag}> on line ${t.line}; pass violation.label`);
    after = addAttr(content, tag, t, `aria-label="${escapeAttr(label)}"`);
    description = `Give the <${tag}> an accessible name: aria-label="${label}".`;
  }

  const diff = formatPatch(structuredPatch(`a/${file}`, `b/${file}`, content, after, undefined, undefined, { context: 3 }), FILE_HEADERS_ONLY);
  return { file, rule: v.rule, line: t.line, description, diff };
}
