import type { Facts } from './facts.ts';
import type { Opinion } from './opinion.ts';

/** First line of the comment: how the next run finds it again. */
export const MARKER = '<!-- s3t-pr-reviewer -->';

/**
 * Text from the pull request or the model, as plain text in one table cell: no Markdown, no HTML,
 * no links, and no @mention or #reference that would notify somebody.
 */
export function plain(text: string, max = 300): string {
  const flat = text.replace(/[\p{Cc}\p{Cf}\s]+/gu, ' ').trim();
  const cut = flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
  return cut
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/[\\`*_{}[\]()!|~]/g, '\\$&')
    .replace(/#/g, '&#35;')
    .replace(/@/g, '@&#8203;')
    .replace(/:\/\//g, ':&#8203;//')
    .replace(/www\./gi, '$&&#8203;');
}

type Result = 'Problem' | 'Look' | 'OK' | 'No data' | 'Note';
type Row = [result: Result, check: string, where: string, details: string];

const MAX_ROWS = 40;
const ORDER: readonly Result[] = ['Problem', 'Look', 'No data', 'OK', 'Note'];
const DIFF_RESULT = { high: 'Problem', medium: 'Look', info: 'Look' } as const;

function diffRows({ diff }: Facts): Row[] {
  if (!diff.ok) return [['No data', 'Diff', '', diff.error]];
  const { filesChanged, linesAdded, linesRemoved, findings, findingCount } = diff.data;
  const size: Row = ['OK', 'Diff', '', `Files: ${filesChanged}. Lines: +${linesAdded}, -${linesRemoved}. Findings: ${findingCount}.`];
  return [size, ...findings.map((f): Row => [DIFF_RESULT[f.severity], f.rule, f.line === null ? f.file : `${f.file}:${f.line}`, f.message])];
}

function a11yRows({ a11y }: Facts): Row[] {
  if (!a11y.ok) return [['No data', 'Accessibility', '', a11y.error]];
  const { pagesChecked, violations } = a11y.data;
  if (violations.length === 0) return [['OK', 'Accessibility', '', `${pagesChecked} pages without a violation`]];
  return violations.map((v) => ['Problem', 'Accessibility', v.route, `${v.message} (WCAG ${v.wcag})`]);
}

const VITALS_RESULT = { good: 'OK', 'needs improvement': 'Look', poor: 'Problem', 'not measured': 'No data' } as const;
const ms = (value: number | null) => (value === null ? 'not measured' : `${Math.round(value)} ms`);

function vitalsRows({ vitals }: Facts): Row[] {
  if (!vitals.ok) return [['No data', 'Web vitals', '', vitals.error]];
  const good = vitals.data.pages.filter((p) => p.lcp === 'good' && p.inp === 'good');
  const slowest = (key: 'lcpMs' | 'inpMs') => ms(Math.max(...good.map((p) => p[key] ?? 0)));
  const rows = vitals.data.pages
    .filter((p) => !good.includes(p))
    .map(({ route, lcp, lcpMs, inp, inpMs }): Row => {
      const results = [VITALS_RESULT[lcp], VITALS_RESULT[inp]];
      return [ORDER.find((r) => results.includes(r as 'OK'))!, 'Web vitals', route, `LCP ${ms(lcpMs)}, INP ${ms(inpMs)} (lab)`];
    });
  // One line for all good pages: the table is for what needs attention.
  if (good.length > 0) rows.push(['OK', 'Web vitals', '', `Good pages: ${good.length}. Slowest: LCP ${slowest('lcpMs')}, INP ${slowest('inpMs')} (lab).`]);
  return rows;
}

export interface ReviewInput {
  facts: Facts;
  /** What the model thinks, or why there is no such part. */
  opinion: { ok: true; data: Opinion; model: string } | { ok: false; reason: string };
  commit: string;
}

export function renderReview({ facts, opinion, commit }: ReviewInput): string {
  const found = [...diffRows(facts), ...a11yRows(facts), ...vitalsRows(facts)].sort((a, b) => ORDER.indexOf(a[0]) - ORDER.indexOf(b[0]));
  const count = (result: Result) => found.filter((r) => r[0] === result).length;
  const rows = found.slice(0, MAX_ROWS);
  if (found.length > rows.length) rows.push(['Note', 'Table', '', `${found.length - rows.length} more rows are not shown`]);
  if (opinion.ok) rows.push(...opinion.data.notes.map((n): Row => ['Note', 'Model', n.topic, n.text]));
  const missing = count('No data') > 0 ? `, ${count('No data')} without data` : '';
  return [
    MARKER,
    `## Automated review: ${count('Problem')} problems, ${count('Look')} to look at${missing}`,
    '',
    opinion.ok ? `**${plain(opinion.model)} says:** ${plain(opinion.data.summary, 600)}` : `Rules only, without a model: ${plain(opinion.reason)}`,
    '',
    '| Result | Check | Where | Details |',
    '| --- | --- | --- | --- |',
    ...rows.map((row) => `| ${row.map((cell) => plain(cell)).join(' | ')} |`),
    '',
    `Commit ${plain(commit.slice(0, 7))}. This is advice: a person has to review and merge.`,
    '',
  ].join('\n');
}
