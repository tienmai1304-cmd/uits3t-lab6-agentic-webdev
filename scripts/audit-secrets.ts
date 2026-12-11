/**
 * CI gate: runs the same scanner as the MCP check_env_leaks tool over the repo.
 * Test files and planted-defect fixtures are excluded on purpose.
 */
import { readFile } from 'node:fs/promises';
import { collectFiles } from '../packages/mcp-audit-server/src/fs.ts';
import { scanForLeaks } from '../packages/mcp-audit-server/src/scanners/index.ts';

const root = process.cwd();
const gitignore = await readFile('.gitignore', 'utf8');
const files = (await collectFiles(root, '.')).filter(
  (f) => !/\.test\.tsx?$/.test(f.path) && !f.path.includes('/fixtures/') && !f.path.startsWith('package-lock'),
);
const findings = scanForLeaks(files, gitignore);
for (const f of findings) console.error(`✗ ${f.kind} ${f.path}:${f.line} ${f.excerpt}`);
console.log(`audit:secrets scanned ${files.length} files → ${findings.length} finding(s)`);
process.exitCode = findings.length ? 1 : 0;
