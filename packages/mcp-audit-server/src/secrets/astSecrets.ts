import ts from 'typescript';
import { mask, type SourceFile } from '../scanners/index.ts';

export interface AstSecretFinding {
  path: string;
  line: number;
  identifier: string;
  /** `identifier = <masked value>`; the literal itself is never returned. */
  excerpt: string;
}

const SCRIPT = /\.(ts|tsx|mts|cts|js|jsx|mjs|cjs)$/;
/** Identifiers that name a credential: apiKey, R2_SECRET, accessToken, client_secret, … */
const SECRET_NAME = /(key|secret|token|passw(or)?d|credential)s?$|^(key|secret|token)/i;
/** "…Key" names that are not credentials (React keys, storage keys, object keys, …). */
const NOT_SECRET_NAME = /(storage|cache|query|i18n|translation|sort|primary|foreign|object|idempotency|public|route|react|map|lookup|hot|short|dedupe|row|item|cursor|field|setting|state|local)_?key$|^(key|keys)$/i;

/** Shannon entropy in bits per character. Random tokens score ≥ 3.5, words and slugs lower. */
export function entropy(value: string): number {
  const counts = new Map<string, number>();
  for (const c of value) counts.set(c, (counts.get(c) ?? 0) + 1);
  let h = 0;
  for (const n of counts.values()) {
    const p = n / value.length;
    h -= p * Math.log2(p);
  }
  return h;
}

/** True for literals that look like a real credential rather than a label, URL or placeholder. */
export function looksLikeSecret(value: string): boolean {
  if (value.length < 12 || /\s/.test(value)) return false;
  if (/^(https?:|\/|\.\/|\$\{|process\.env|import\.meta)/.test(value)) return false;
  if (/^(x+|\*+|<[^>]+>|your[-_].*|changeme|example.*|placeholder.*|todo.*)$/i.test(value)) return false;
  // kebab/snake/dot slugs made of dictionary-ish parts: "auth-token-storage", "lab6.self-audit.v1"
  if (/^[a-z][a-z0-9]*([-_.:][a-z0-9]+)*$/.test(value) && !/\d{4,}/.test(value)) return false;
  return /[a-z]/i.test(value) && /\d/.test(value) && entropy(value) >= 3;
}

function nameOf(node: ts.Node | undefined): string | null {
  if (!node) return null;
  if (ts.isIdentifier(node) || ts.isPrivateIdentifier(node)) return node.text;
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  if (ts.isPropertyAccessExpression(node)) return node.name.text;
  if (ts.isElementAccessExpression(node) && ts.isStringLiteral(node.argumentExpression)) return node.argumentExpression.text;
  return null;
}

function literalOf(node: ts.Node | undefined): string | null {
  if (!node) return null;
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  if (ts.isAsExpression(node) || ts.isSatisfiesExpression(node) || ts.isParenthesizedExpression(node)) return literalOf(node.expression);
  return null;
}

/**
 * AST pass with the TypeScript compiler API: string literals assigned to
 * identifiers whose name says key/secret/token — in variable declarations,
 * object properties, class fields, default parameters and `x.apiKey = '…'`.
 * Unlike a line regex it is not fooled by formatting, comments or line breaks.
 */
export function scanAstSecrets(files: readonly SourceFile[]): AstSecretFinding[] {
  const findings: AstSecretFinding[] = [];
  for (const file of files) {
    if (!SCRIPT.test(file.path) || file.path.endsWith('.d.ts')) continue;
    const kind = file.path.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
    const sf = ts.createSourceFile(file.path, file.content, ts.ScriptTarget.Latest, true, kind);
    const report = (nameNode: ts.Node | undefined, valueNode: ts.Node | undefined, at: ts.Node) => {
      const name = nameOf(nameNode);
      const value = literalOf(valueNode);
      if (!name || value === null || !SECRET_NAME.test(name) || NOT_SECRET_NAME.test(name) || !looksLikeSecret(value)) return;
      const { line } = sf.getLineAndCharacterOfPosition(at.getStart(sf));
      findings.push({ path: file.path, line: line + 1, identifier: name, excerpt: `${name} = ${mask(value)}` });
    };
    const visit = (node: ts.Node): void => {
      if (ts.isVariableDeclaration(node) || ts.isPropertyDeclaration(node) || ts.isParameter(node)) {
        report(node.name, node.initializer, node);
      } else if (ts.isPropertyAssignment(node)) {
        report(node.name, node.initializer, node);
      } else if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken) {
        report(node.left, node.right, node);
      }
      ts.forEachChild(node, visit);
    };
    visit(sf);
  }
  return findings;
}
