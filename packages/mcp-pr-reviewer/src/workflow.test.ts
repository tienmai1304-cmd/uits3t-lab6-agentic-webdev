import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** The rules that keep secrets away from the code of a pull request. A small edit could undo them unnoticed. */
const workflow = readFileSync(new URL('../../../.github/workflows/pr-review.yml', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const code = workflow.replace(/^\s*#.*$/gm, '');
const [, measure = '', review = ''] = code.split(/^ {2}(?:measure|review):$/m);

describe('pr-review.yml', () => {
  it('runs on pull_request and can only read by default', () => {
    expect(code).toMatch(/^on:\n {2}pull_request:$/m);
    expect(code).not.toContain('pull_request_target');
    expect(code).toMatch(/^permissions:\n {2}contents: read$/m);
  });

  it('the job that runs the pull request has no secret, no token and no extra permission', () => {
    expect(measure).toContain('npm run build:demo');
    expect(measure).not.toMatch(/secrets\.|github\.token|permissions:/);
    expect(measure).toContain('persist-credentials: false');
  });

  it('the job with the key skips forks and runs only code of the base branch', () => {
    expect(review).toContain('github.event.pull_request.head.repo.full_name == github.repository');
    expect(review).toContain('ref: ${{ github.event.pull_request.base.sha }}');
    expect(review).toContain('npm ci --ignore-scripts');
    expect(review).toContain('persist-credentials: false');
    expect(review).not.toContain('cache:');
    expect(review).toMatch(/permissions:\n {6}contents: read\n {6}pull-requests: write\n {4}steps:/);
  });

  it('no script contains an expression: a branch name could carry shell code', () => {
    const scripts = [...code.matchAll(/^( +)(?:- )?run: (?:\|\n((?:\1 +.*\n|\n)+)|(.*)$)/gm)].map((m) => m[2] ?? m[3] ?? '');
    expect(scripts.length).toBeGreaterThan(5);
    expect(scripts.filter((s) => s.includes('${{'))).toEqual([]);
  });

  it('cannot approve or merge', () => {
    expect(code).not.toMatch(/gh pr|\/merge|contents: write/);
  });
});
