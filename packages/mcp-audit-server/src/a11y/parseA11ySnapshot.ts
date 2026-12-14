/**
 * Pure parser for Playwright aria snapshots — `page.locator('body').ariaSnapshot()`
 * and Playwright MCP `browser_snapshot` (same YAML-like format, plus [ref=…]).
 * `page.accessibility.snapshot()` was removed from Playwright; this text format
 * is the supported accessibility tree. No node: imports (browser-safe).
 *
 *   - main:
 *     - heading "Evidence feed" [level=1]
 *     - button "Verify evidence" [pressed]
 *     - button            ← no accessible name
 *     - link:             ← no name, only a /url child
 *       - /url: /post/p2
 */

export interface A11yNode {
  role: string;
  /** Accessible name; null when the snapshot shows none. */
  name: string | null;
  /** `[level=2]` → { level: '2' }, `[pressed]` → { pressed: true }. */
  attrs: Record<string, string | true>;
  /** Inline text after `role:` (e.g. `- paragraph: Hello`). */
  text: string | null;
  depth: number;
  /** 1-based line in the snapshot. */
  line: number;
  /** Ancestor chain for locating the node, e.g. `main > article > form "New post"`. */
  path: string;
}

export type A11yRule = 'button-name' | 'link-name' | 'input-name' | 'image-name' | 'heading-order';

export interface A11yViolation {
  rule: A11yRule;
  role: string;
  line: number;
  path: string;
  snippet: string;
  message: string;
  /** WCAG 2.2 success criterion. */
  wcag: string;
}

export interface A11yReport {
  nodes: A11yNode[];
  violationCount: number;
  violations: A11yViolation[];
  stats: { buttons: number; links: number; inputs: number; headings: number };
}

const INPUT_ROLES = new Set(['textbox', 'searchbox', 'checkbox', 'radio', 'combobox', 'listbox', 'spinbutton', 'slider', 'switch']);
const LINE = /^(\s*)- (?<role>[a-z][a-z-]*)(?: "(?<name>(?:[^"\\]|\\.)*)")?(?<attrs>(?: \[[^\]]*\])*)(?<colon>:)?(?: (?<text>.*))?$/;

function parseAttrs(raw: string): Record<string, string | true> {
  const attrs: Record<string, string | true> = {};
  for (const m of raw.matchAll(/\[([^\]=]+)(?:=([^\]]*))?\]/g)) attrs[m[1]!.trim()] = m[2] ?? true;
  return attrs;
}

const label = (n: Pick<A11yNode, 'role' | 'name'>) => (n.name ? `${n.role} "${n.name}"` : n.role);

export function parseNodes(snapshot: string): A11yNode[] {
  const nodes: A11yNode[] = [];
  const stack: A11yNode[] = [];
  snapshot.split(/\r?\n/).forEach((raw, i) => {
    const m = LINE.exec(raw);
    if (!m?.groups) return; // property lines (`- /url: …`), blanks, free text
    const depth = Math.floor((m[1] ?? '').length / 2);
    while (stack.length && stack[stack.length - 1]!.depth >= depth) stack.pop();
    const g = m.groups;
    const node: A11yNode = {
      role: g.role!,
      name: g.name !== undefined && g.name !== '' ? g.name.replace(/\\(.)/g, '$1') : null,
      attrs: parseAttrs(g.attrs ?? ''),
      text: g.text?.trim() || null,
      depth,
      line: i + 1,
      path: [...stack.map(label)].join(' > '),
    };
    nodes.push(node);
    stack.push(node);
  });
  return nodes;
}

/**
 * Flags what a screen-reader user cannot operate or navigate:
 * unnamed buttons/links (WCAG 4.1.2 / 2.4.4), form controls without a name
 * (1.3.1 / 4.1.2), images without alt text (1.1.1) and heading levels that
 * skip, e.g. h1 → h3 (1.3.1 / 2.4.6).
 */
export function parseA11ySnapshot(snapshot: string): A11yReport {
  const nodes = parseNodes(snapshot);
  const violations: A11yViolation[] = [];
  const stats = { buttons: 0, links: 0, inputs: 0, headings: 0 };
  const push = (n: A11yNode, rule: A11yRule, wcag: string, message: string) =>
    violations.push({ rule, role: n.role, line: n.line, path: n.path, snippet: `${label(n)}${Object.keys(n.attrs).length ? ' […]' : ''}`, message, wcag });

  let prevLevel: number | null = null;
  for (const n of nodes) {
    const named = n.name !== null || n.text !== null;
    if (n.role === 'button') {
      stats.buttons++;
      if (!named) push(n, 'button-name', '4.1.2', 'Button has no accessible name: add visible text or aria-label.');
    } else if (n.role === 'link') {
      stats.links++;
      if (!named) push(n, 'link-name', '2.4.4', 'Link has no accessible name: add link text, or alt text on its image.');
    } else if (INPUT_ROLES.has(n.role)) {
      stats.inputs++;
      if (!named) push(n, 'input-name', '1.3.1', `Form control (${n.role}) has no label: connect a <label for> or aria-label.`);
    } else if (n.role === 'img') {
      if (!named) push(n, 'image-name', '1.1.1', 'Image has no text alternative: add alt text, or alt="" if decorative.');
    } else if (n.role === 'heading') {
      stats.headings++;
      const level = Number(n.attrs.level);
      if (Number.isInteger(level)) {
        if (prevLevel !== null && level > prevLevel + 1) {
          push(n, 'heading-order', '1.3.1', `Heading level jumps from h${prevLevel} to h${level}; use h${prevLevel + 1}.`);
        }
        prevLevel = level;
      }
    }
  }
  return { nodes, violationCount: violations.length, violations, stats };
}
