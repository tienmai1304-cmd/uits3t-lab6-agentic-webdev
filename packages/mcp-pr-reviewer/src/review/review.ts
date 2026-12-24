import { ApiError } from '@google/genai';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { startReviewServer } from '../http.ts';
import { log } from '../log.ts';
import { collectFacts } from './facts.ts';
import { askModel, type Generate } from './opinion.ts';
import { renderReview, type ReviewInput } from './render.ts';

export interface ReviewOptions {
  inputDir: string;
  commit: string;
  /** null: no API key, so the rules speak alone. */
  model: { name: string; generate: Generate } | null;
}

/** Status only: the message of an API error can be long and is written for developers. */
const reasonOf = (err: unknown) => (err instanceof ApiError ? `the model API answered with HTTP ${err.status}` : (err as Error).message);

async function opinionOf(client: Client, model: ReviewOptions['model']): Promise<ReviewInput['opinion']> {
  if (!model) return { ok: false, reason: 'GEMINI_API_KEY is not set' };
  try {
    return { ok: true, data: await askModel(model.generate, model.name, client), model: model.name };
  } catch (err) {
    log('model failed:', reasonOf(err));
    return { ok: false, reason: reasonOf(err) };
  }
}

/** Starts the MCP server for this one review and returns the comment. A failing model never fails the review. */
export async function reviewPullRequest({ inputDir, commit, model }: ReviewOptions): Promise<string> {
  const server = await startReviewServer(inputDir);
  const client = new Client({ name: 's3t-pr-reviewer', version: '1.0.0' });
  try {
    await client.connect(new StreamableHTTPClientTransport(server.url));
    const facts = await collectFacts(client);
    return renderReview({ facts, opinion: await opinionOf(client, model), commit });
  } finally {
    await client.close();
    await server.close();
  }
}
