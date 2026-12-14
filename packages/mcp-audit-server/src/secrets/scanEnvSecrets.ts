import { gitignoreCoversEnv, scanForLeaks, type LeakKind, type SourceFile } from '../scanners/index.ts';
import { scanAstSecrets } from './astSecrets.ts';

export type SecretKind = LeakKind | 'ast-secret-literal' | 'secret-in-ignored-env';
export type Severity = 'high' | 'info';

export interface SecretFinding {
  kind: SecretKind;
  severity: Severity;
  detector: 'regex' | 'ast';
  path: string;
  line: number;
  /** Always masked. */
  excerpt: string;
}

export interface SecretReport {
  scannedFiles: number;
  /** High-severity findings only: what must be fixed before committing. */
  leakCount: number;
  envFiles: { path: string; gitignored: boolean }[];
  findings: SecretFinding[];
}

const isEnvFile = (path: string) => /(^|\/)\.env(\..+)?$/.test(path) && !path.endsWith('.env.example');

/**
 * scan_env_secrets: regex rules (the Ex 2.1 scanner) + a TypeScript AST pass,
 * deduplicated per line. Values in a .env that .gitignore covers are where
 * secrets belong, so they are reported as `info`; the same value in source,
 * config or an un-ignored .env is `high`.
 */
export function scanEnvSecrets(files: readonly SourceFile[], gitignore: string): SecretReport {
  const ignored = gitignoreCoversEnv(gitignore);
  const findings: SecretFinding[] = [];
  const seen = new Set<string>();
  const add = (f: SecretFinding) => {
    const key = `${f.path}:${f.line}`;
    if (f.line > 0 && seen.has(key)) return;
    seen.add(key);
    findings.push(f);
  };

  for (const f of scanForLeaks(files, gitignore)) {
    const inIgnoredEnv = isEnvFile(f.path) && ignored && f.kind !== 'env-not-gitignored';
    add({
      kind: inIgnoredEnv ? 'secret-in-ignored-env' : f.kind,
      severity: inIgnoredEnv ? 'info' : 'high',
      detector: 'regex',
      path: f.path,
      line: f.line,
      excerpt: f.excerpt,
    });
  }
  for (const f of scanAstSecrets(files)) {
    add({ kind: 'ast-secret-literal', severity: 'high', detector: 'ast', path: f.path, line: f.line, excerpt: f.excerpt });
  }

  findings.sort((a, b) => (a.severity === b.severity ? a.path.localeCompare(b.path) || a.line - b.line : a.severity === 'high' ? -1 : 1));
  return {
    scannedFiles: files.length,
    leakCount: findings.filter((f) => f.severity === 'high').length,
    envFiles: files.filter((f) => isEnvFile(f.path)).map((f) => ({ path: f.path, gitignored: ignored })),
    findings,
  };
}
