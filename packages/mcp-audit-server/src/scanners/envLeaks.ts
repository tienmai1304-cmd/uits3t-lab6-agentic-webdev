/**
 * Pure, browser-safe secret scanner. Works on in-memory file contents so it
 * can run inside the MCP server, unit tests and the web demo alike.
 */
export interface SourceFile {
  path: string;
  content: string;
}

export type LeakKind =
  | 'aws-access-key'
  | 'private-key'
  | 'generic-secret-assignment'
  | 'openai-style-key'
  | 'github-token'
  | 'heroku-url'
  | 'secret-in-client-env'
  | 'env-not-gitignored';

export interface LeakFinding {
  kind: LeakKind;
  path: string;
  line: number;
  /** Masked excerpt: never echo the full secret back to the model. */
  excerpt: string;
}

const RULES: { kind: LeakKind; re: RegExp }[] = [
  { kind: 'aws-access-key', re: /\b(AKIA|ASIA)[0-9A-Z]{16}\b/ },
  { kind: 'private-key', re: /-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----/ },
  { kind: 'openai-style-key', re: /\bsk-(proj-|ant-)?[A-Za-z0-9_-]{20,}\b/ },
  { kind: 'github-token', re: /\bgh[pousr]_[A-Za-z0-9]{36,}\b/ },
  { kind: 'heroku-url', re: /https?:\/\/[a-z0-9-]+\.herokuapp\.com/i },
  {
    kind: 'generic-secret-assignment',
    re: /(?<![\w-])(secret|api[_-]?secret|secret[_-]?access[_-]?key|password|private[_-]?key)\b["']?\s*[:=]\s*["'][^"'\s]{8,}["']/i,
  },
  { kind: 'secret-in-client-env', re: /\bVITE_[A-Z0-9_]*(SECRET|PRIVATE|PASSWORD)[A-Z0-9_]*\s*=\s*\S+/ },
];

export function mask(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length <= 12) return '****';
  return `${trimmed.slice(0, 6)}…${trimmed.slice(-2)} (${trimmed.length} chars)`;
}

export function scanForLeaks(files: readonly SourceFile[], gitignore = ''): LeakFinding[] {
  const findings: LeakFinding[] = [];
  for (const file of files) {
    file.content.split(/\r?\n/).forEach((text, i) => {
      for (const rule of RULES) {
        const m = rule.re.exec(text);
        if (m) findings.push({ kind: rule.kind, path: file.path, line: i + 1, excerpt: mask(m[0]) });
      }
    });
  }
  const ignored = gitignoreCoversEnv(gitignore);
  for (const file of files) {
    const name = file.path.split('/').pop() ?? '';
    if (/^\.env(\..+)?$/.test(name) && name !== '.env.example' && !ignored) {
      findings.push({ kind: 'env-not-gitignored', path: file.path, line: 0, excerpt: '.env file is not covered by .gitignore' });
    }
  }
  return findings;
}

/** True when .gitignore contains a rule that ignores `.env` files. */
export function gitignoreCoversEnv(gitignore: string): boolean {
  return gitignore
    .split(/\r?\n/)
    .map((l) => l.trim())
    .some((l) => l === '.env' || l === '.env*' || l === '.env.*' || l === '*.env' || l === '**/.env');
}
