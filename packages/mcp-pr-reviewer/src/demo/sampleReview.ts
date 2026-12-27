import { fileURLToPath } from 'node:url';
import { reviewPullRequest } from '../review/review.ts';

const PLANTED = fileURLToPath(new URL('../../fixtures/planted', import.meta.url));
/** Shown on /bonus/3. */
export const RECORDING = new URL('../../../../apps/web/src/bonus/reviewer/sampleReview.json', import.meta.url);

/** Back from the escaped Markdown of `plain()` to the text a reader of the comment sees. */
const shown = (markdown: string) =>
  markdown
    .replace(/&#8203;/g, '')
    .replace(/&#35;/g, '#')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\\(.)/g, '$1');

/** Runs the real reviewer (MCP server, tools, table) on a made-up pull request with planted mistakes, without a model. */
export async function sampleReview() {
  const markdown = await reviewPullRequest({ inputDir: PLANTED, commit: 'example', model: null });
  const lines = markdown.split('\n');
  const rows = lines
    .filter((line) => line.startsWith('| '))
    .slice(2) // header and separator
    .map((line) => {
      const [result = '', check = '', where = '', details = ''] = line.slice(2, -2).split(' | ').map(shown);
      return { result, check, where, details };
    });
  return { title: shown(lines.find((line) => line.startsWith('## '))!.slice(3)), rows };
}
