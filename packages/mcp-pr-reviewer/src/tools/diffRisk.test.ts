import { describe, expect, it } from 'vitest';
import { diffRisk } from './diffRisk.ts';
import { parseDiff } from './parseDiff.ts';

/** A diff that adds a file with these lines. */
const added = (path: string, lines: string[]) =>
  [`diff --git a/${path} b/${path}`, 'new file mode 100644', 'index 0000000..1111111', '--- /dev/null', `+++ b/${path}`, `@@ -0,0 +1,${lines.length} @@`, ...lines.map((l) => `+${l}`), ''].join('\n');
const filler = (n: number) => Array.from({ length: n }, (_, i) => `export const v${i} = ${i};`);
const rules = (diff: string) => diffRisk(diff).findings.map((f) => `${f.rule} ${f.file}:${f.line}`);

describe('parseDiff', () => {
  it('numbers added lines as in the new file, over several hunks', () => {
    const diff = ['diff --git a/x.ts b/x.ts', '--- a/x.ts', '+++ b/x.ts', '@@ -1,2 +1,3 @@', ' a', '+b', ' c', '@@ -10,2 +11,2 @@ fn()', '-d', '+e', ' f', '\\ No newline at end of file', ''].join('\n');
    expect(parseDiff(diff)).toEqual([{ path: 'x.ts', status: 'modified', added: [{ line: 2, text: 'b' }, { line: 11, text: 'e' }], removedCount: 1 }]);
  });

  it('is not fooled by added lines that look like diff headers', () => {
    const files = parseDiff(added('notes.md', ['++ b/hidden.ts', 'diff --git a/y b/y', '@@ -1 +1 @@']) + added('z.ts', ['z']));
    expect(files.map((f) => [f.path, f.added.length])).toEqual([['notes.md', 3], ['z.ts', 1]]);
  });

  it('knows renamed, deleted and quoted files', () => {
    const diff = [
      'diff --git a/old.ts b/new.ts', 'similarity index 100%', 'rename from old.ts', 'rename to new.ts',
      'diff --git a/gone.ts b/gone.ts', 'deleted file mode 100644', '--- a/gone.ts', '+++ /dev/null', '@@ -1 +0,0 @@', '-x',
      'diff --git "a/t\\303\\251.ts" "b/t\\303\\251.ts"', 'new file mode 100644', '',
    ].join('\n');
    expect(parseDiff(diff).map((f) => [f.path, f.status])).toEqual([['new.ts', 'renamed'], ['gone.ts', 'deleted'], ['t\\303\\251.ts', 'added']]);
  });
});

describe('diffRisk', () => {
  it('finds secrets with file and line, and never repeats them', () => {
    const secret = `AKIA${'ABCDEFGH12345678'}`;
    const report = diffRisk(added('apps/api/src/s3.ts', ['// config', `const id = '${secret}';`]));
    expect(report.findings).toMatchObject([{ rule: 'secret', severity: 'high', file: 'apps/api/src/s3.ts', line: 2 }]);
    expect(JSON.stringify(report)).not.toContain(secret);
  });

  it.each([
    ["import Grid from 'gridfs-stream';", 'apps/api/src/a.ts'],
    ["const storage = require('multer-gridfs-storage');", 'apps/api/src/a.ts'],
    ["import firebase from 'firebase';", 'apps/web/src/a.ts'],
    ["import FormData from 'form-data';", 'apps/web/src/a.ts'],
    ['ReactDOM.render(<App />, root);', 'apps/web/src/a.tsx'],
    ["server.tool('x', handler);", 'packages/p/src/a.ts'],
    ['maxSteps: 5,', 'packages/p/src/a.ts'],
  ])('flags %s', (line, path) => {
    expect(rules(added(path, [line]))).toEqual([`forbidden-code ${path}:1`]);
  });

  it('leaves alone what only looks forbidden, and planted defects in tests and fixtures', () => {
    expect(rules(added('apps/web/src/a.ts', ["import { initializeApp } from 'firebase/app';", 'server.toolbar(1);']))).toEqual([]);
    expect(rules(added('README.md', ["never import 'gridfs-stream'"]))).toEqual([]);
    expect(rules(added('packages/p/src/a.test.ts', ['maxSteps: 5,']) + added('packages/p/fixtures/x.ts', ['maxSteps: 5,']))).toEqual([]);
    // Removing old code is what we want.
    expect(rules('diff --git a/a.ts b/a.ts\n--- a/a.ts\n+++ b/a.ts\n@@ -1 +0,0 @@\n-maxSteps: 5,\n')).toEqual([]);
  });

  it('flags a committed .env file, not the template', () => {
    expect(rules(added('apps/api/.env', ['PORT=1']) + added('apps/api/.env.example', ['PORT=']))).toEqual(['env-file apps/api/.env:null']);
  });

  it('asks for a test per package, and browser tests count for the web app', () => {
    const api = added('apps/api/src/new.ts', filler(12));
    const web = added('apps/web/src/new.ts', filler(12));
    expect(rules(api + web)).toEqual(['missing-tests apps/api:null', 'missing-tests apps/web:null']);
    expect(rules(api + web + added('apps/api/src/new.test.ts', ['x']) + added('tests/e2e/new.spec.ts', ['x']))).toEqual([]);
    expect(rules(added('apps/api/src/small.ts', filler(3)))).toEqual([]);
  });

  it('names files that need a careful look, most severe findings first', () => {
    const report = diffRisk(added('.github/workflows/x.yml', ['on: push']) + added('packages/p/src/a.ts', ['maxSteps: 5,']));
    expect(report.findings.map((f) => f.severity)).toEqual(['high', 'info']);
  });

  it('an empty diff has no findings', () => {
    expect(diffRisk('')).toMatchObject({ filesChanged: 0, findingCount: 0, findings: [] });
  });
});
