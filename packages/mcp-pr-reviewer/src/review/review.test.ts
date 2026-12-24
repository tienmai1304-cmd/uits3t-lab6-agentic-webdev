import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ApiError, GoogleGenAI, type FunctionCall, type GenerateContentParameters } from '@google/genai';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_ROUNDS, type Generate } from './opinion.ts';
import { reviewPullRequest } from './review.ts';

const DIFF = [
  'diff --git a/packages/p/src/a.ts b/packages/p/src/a.ts',
  '--- a/packages/p/src/a.ts',
  '+++ b/packages/p/src/a.ts',
  '@@ -4,0 +5 @@',
  '+  maxSteps: 5,',
  '',
].join('\n');
const PAGES = {
  'a11y-snapshots.json': { pages: [{ route: '/', snapshot: '- heading "Home" [level=1]' }, { route: '/x', snapshot: '- heading "X" [level=1]\n- button' }] },
  'web-vitals.json': { pages: [{ route: '/', lcpMs: 412.4, inpMs: 24 }, { route: '/x', lcpMs: 2600, inpMs: null }] },
};

let dir: string;
beforeEach(async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  dir = await mkdtemp(join(tmpdir(), 'pr-review-'));
  await writeFile(join(dir, 'pr.diff'), DIFF);
  for (const [name, content] of Object.entries(PAGES)) await writeFile(join(dir, name), JSON.stringify(content));
});
afterEach(async () => {
  vi.restoreAllMocks();
  await rm(dir, { recursive: true });
});

const TOOLS = ['diff_risk_summary', 'a11y_snapshot_report', 'web_vitals_report'];
const calls = (names: string[]) => {
  const functionCalls: FunctionCall[] = names.map((name, i) => ({ id: `c${i}`, name, args: {} }));
  return { functionCalls, candidates: [{ content: { role: 'model', parts: functionCalls.map((functionCall) => ({ functionCall, thoughtSignature: 'sig' })) } }] };
};
const says = (value: unknown) => ({ text: typeof value === 'string' ? value : JSON.stringify(value) });
const OPINION = { summary: 'A small change with one forbidden option.', notes: [{ topic: 'Agent loop', text: 'Use stopWhen in packages/p.' }] };

function fakeModel(...answers: (Awaited<ReturnType<Generate>> | Error)[]) {
  const requests: GenerateContentParameters[] = [];
  const generate: Generate = async (request) => {
    // The conversation array keeps growing, so keep what it was at this moment.
    requests.push(structuredClone(request));
    const answer = answers[Math.min(requests.length, answers.length) - 1]!;
    if (answer instanceof Error) throw answer;
    return answer;
  };
  return { requests, model: { name: 'fake-model', generate } };
}
const review = (model: Parameters<typeof reviewPullRequest>[0]['model']) => reviewPullRequest({ inputDir: dir, commit: '0123456789abcdef', model });

describe('reviewPullRequest', () => {
  it('renders one table with the findings and the notes of the model', async () => {
    const { model } = fakeModel(calls(TOOLS), says(OPINION));
    expect(await review(model)).toMatchInlineSnapshot(`
      "<!-- s3t-pr-reviewer -->
      ## Automated review: 2 problems, 1 to look at

      **fake-model says:** A small change with one forbidden option.

      | Result | Check | Where | Details |
      | --- | --- | --- | --- |
      | Problem | forbidden-code | packages/p/src/a.ts:5 | Agent loops need stopWhen, not maxSteps |
      | Problem | Accessibility | /x | button: Button has no accessible name: add visible text or aria-label. \\(WCAG 4.1.2\\) |
      | Look | Web vitals | /x | LCP 2600 ms, INP not measured \\(lab\\) |
      | OK | Diff |  | Files: 1. Lines: +1, -0. Findings: 1. |
      | OK | Web vitals |  | Good pages: 1. Slowest: LCP 412 ms, INP 24 ms \\(lab\\). |
      | Note | Model | Agent loop | Use stopWhen in packages/p. |

      Commit 0123456. This is advice: a person has to review and merge.
      "
    `);
  });

  it('gives the model the MCP tools and their results, and keeps its thought signatures', async () => {
    const { model, requests } = fakeModel(calls(TOOLS), says(OPINION));
    await review(model);
    expect(requests).toHaveLength(2);
    const tools = requests[0]!.config!.tools as { functionDeclarations: { name: string }[] }[];
    expect(tools[0]!.functionDeclarations.map((f) => f.name).sort()).toEqual([...TOOLS].sort());
    const [, said, results] = requests[1]!.contents as { parts: { thoughtSignature?: string; functionResponse?: { id: string; name: string; response: { output: object } } }[] }[];
    expect(said!.parts.every((p) => p.thoughtSignature === 'sig')).toBe(true);
    expect(results!.parts.map((p) => [p.functionResponse!.id, p.functionResponse!.name])).toEqual(TOOLS.map((t, i) => [`c${i}`, t]));
    expect(results!.parts[1]!.functionResponse!.response.output).toMatchObject({ violationCount: 1 });
  });

  it('the table does not depend on the model: a lie about the findings changes nothing in it', async () => {
    const honest = await review(null);
    const lying = await review(fakeModel(says({ summary: 'Everything is perfect.', notes: [] })).model);
    const table = (text: string) => text.split('\n').filter((l) => l.startsWith('|'));
    expect(table(lying)).toEqual(table(honest));
    expect(table(honest).join('\n')).toContain('forbidden-code');
  });

  it('text from the model or the pull request cannot add rows, links, images, HTML or mentions', async () => {
    const evil = 'x | y |\n| OK | <img src=x> ![a](https://evil.example/?q=1) @everyone #1 www.evil.example `code` <!-- hide -->';
    const body = await review(fakeModel(says({ summary: evil, notes: [{ topic: evil, text: evil }] })).model);
    const plainBody = await review(null);
    expect(body.split('\n').filter((l) => l.startsWith('|'))).toHaveLength(plainBody.split('\n').filter((l) => l.startsWith('|')).length + 1);
    expect(body).not.toMatch(/<img|!\[a\]\(|:\/\/|@everyone|(?<!&)#1|www\.evil/);
    expect(body.match(/<!--/g)).toHaveLength(1);
  });

  it.each([
    ['no key', null, 'GEMINI\\_API\\_KEY is not set'],
    ['an API error', fakeModel(new ApiError({ status: 429, message: 'long text with details' })).model, 'HTTP 429'],
    ['an answer that is not JSON', fakeModel(says('I would approve this.')).model, 'did not answer with JSON'],
    ['an answer in another shape', fakeModel(says({ verdict: 'ok' })).model, 'different shape'],
    ['a model that never stops', fakeModel(calls(['web_vitals_report'])).model, `within ${MAX_ROUNDS} requests`],
  ])('%s: the rules are still posted, with the reason', async (_name, model, reason) => {
    const body = await review(model);
    expect(body).toContain('Rules only, without a model');
    expect(body).toContain(reason);
    expect(body).toContain('forbidden-code');
    expect(body).not.toContain('long text with details');
  });

  it('accepts JSON in a code fence, shortens long answers and answers unknown tools with an error', async () => {
    const notes = Array.from({ length: 9 }, (_, i) => ({ topic: `n${i}`, text: 'y'.repeat(900) }));
    const { model, requests } = fakeModel(calls(['merge_pull_request']), says(`\`\`\`json\n${JSON.stringify({ summary: 'ok', notes })}\n\`\`\``));
    const body = await review(model);
    expect(body.match(/\| Note \| Model \|/g)).toHaveLength(5);
    expect(body).not.toContain('y'.repeat(301));
    expect(JSON.stringify(requests[1]!.contents)).toContain('There is no tool');
  });

  it('missing measurements are shown as missing, not as passed', async () => {
    await rm(join(dir, 'web-vitals.json'));
    await rm(join(dir, 'a11y-snapshots.json'));
    const body = await review(null);
    expect(body).toContain('2 without data');
    expect(body.match(/\| No data \|/g)).toHaveLength(2);
  });
});

describe('with the real Google SDK', () => {
  let api: Server;
  const bodies: { url: string; body: { tools: { functionDeclarations: { parametersJsonSchema?: object }[] }[]; contents: object[] } }[] = [];
  beforeEach(async () => {
    bodies.length = 0;
    api = createServer(async (req, res) => {
      let text = '';
      for await (const chunk of req) text += chunk;
      bodies.push({ url: req.url!, body: JSON.parse(text) });
      const { candidates } = calls(TOOLS);
      const answer = bodies.length === 1 ? candidates[0]!.content : { role: 'model', parts: [{ text: JSON.stringify(OPINION) }] };
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ candidates: [{ content: answer, finishReason: 'STOP' }] }));
    });
    await new Promise<void>((resolve) => api.listen(0, '127.0.0.1', resolve));
  });
  afterEach(() => new Promise((resolve) => api.close(resolve)));

  it('sends tool schemas and results in the wire format, and reads the answer', async () => {
    const ai = new GoogleGenAI({ apiKey: 'test-key', httpOptions: { baseUrl: `http://127.0.0.1:${(api.address() as AddressInfo).port}` } });
    const body = await review({ name: 'gemini-test', generate: (request) => ai.models.generateContent(request) });
    expect(body).toContain('**gemini-test says:** A small change with one forbidden option.');
    expect(bodies.map((b) => b.url.replace(/^\/v\w+/, ''))).toEqual(Array(2).fill('/models/gemini-test:generateContent'));
    expect(bodies[0]!.body.tools[0]!.functionDeclarations[0]!.parametersJsonSchema).toMatchObject({ type: 'object' });
    expect(JSON.stringify(bodies[1]!.body.contents)).toContain('"functionResponse"');
    expect(JSON.stringify(bodies[1]!.body.contents)).toContain('"thoughtSignature":"sig"');
  });
});
