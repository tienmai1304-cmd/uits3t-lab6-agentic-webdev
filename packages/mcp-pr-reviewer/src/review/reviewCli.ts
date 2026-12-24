/**
 * Writes the review comment to a file: `npm run review -w @lab6/mcp-pr-reviewer -- INPUT_DIR OUTPUT_FILE`.
 * Paths are relative to the repository root. Posting is a separate program with a separate token.
 */
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { GoogleGenAI } from '@google/genai';
import { log } from '../log.ts';
import { reviewPullRequest } from './review.ts';

const DEFAULT_MODEL = 'gemini-3.8-flash';

const [inputDir, outputFile] = process.argv.slice(2);
if (!inputDir || !outputFile) {
  log('Usage: review INPUT_DIR OUTPUT_FILE');
  process.exit(2);
}
const base = process.env.INIT_CWD ?? process.cwd();
const apiKey = process.env.GEMINI_API_KEY?.trim();
const name = process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL;
const ai = apiKey ? new GoogleGenAI({ apiKey, httpOptions: { timeout: 60_000, retryOptions: { attempts: 3 } } }) : null;

const review = await reviewPullRequest({
  inputDir: resolve(base, inputDir),
  commit: process.env.HEAD_SHA ?? 'local',
  model: ai ? { name, generate: (request) => ai.models.generateContent(request) } : null,
});
await writeFile(resolve(base, outputFile), review);
log(`wrote ${outputFile}`);
