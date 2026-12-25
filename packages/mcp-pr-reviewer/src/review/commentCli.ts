/** Posts a review file on the pull request: `npm run comment -w @lab6/mcp-pr-reviewer -- FILE`. Runs in GitHub Actions. */
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { z } from 'zod';
import { log } from '../log.ts';
import { upsertComment } from './comment.ts';

const Env = z.object({
  GITHUB_TOKEN: z.string().min(1),
  GITHUB_REPOSITORY: z.string().regex(/^[\w.-]+\/[\w.-]+$/),
  PR_NUMBER: z.coerce.number().int().positive(),
  GITHUB_API_URL: z.url().optional(),
});
const file = process.argv[2];
const env = Env.safeParse(process.env);
if (!file || !env.success) {
  log('Needs a file, GITHUB_TOKEN, GITHUB_REPOSITORY and PR_NUMBER');
  process.exit(2);
}
const { GITHUB_TOKEN: token, GITHUB_REPOSITORY: repository, PR_NUMBER: pullRequest, GITHUB_API_URL: apiUrl } = env.data;
const body = await readFile(resolve(process.env.INIT_CWD ?? process.cwd(), file), 'utf8');
const outcome = await upsertComment({ token, repository, pullRequest, ...(apiUrl ? { apiUrl } : {}) }, body);
log(`comment ${outcome}`);
