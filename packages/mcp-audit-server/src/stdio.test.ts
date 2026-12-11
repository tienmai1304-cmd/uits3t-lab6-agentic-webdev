import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const PKG = fileURLToPath(new URL('..', import.meta.url));

describe('stdio transport discipline', () => {
  it('writes only JSON-RPC frames to stdout and diagnostics to stderr', async () => {
    const child = spawn(process.execPath, ['--import', 'tsx', 'src/index.ts'], {
      cwd: PKG,
      env: { ...process.env, MCP_AUDIT_ROOT: 'fixtures' },
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => (stdout += d));
    child.stderr.on('data', (d) => (stderr += d));
    const send = (msg: object) => child.stdin.write(JSON.stringify(msg) + '\n');
    send({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } },
    });
    send({ jsonrpc: '2.0', method: 'notifications/initialized' });
    send({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'check_env_leaks', arguments: { dir: 'planted' } } });
    await new Promise<void>((resolve, reject) => {
      const t = setTimeout(() => reject(new Error(`timeout; stdout=${stdout} stderr=${stderr}`)), 15000);
      child.stdout.on('data', () => {
        if (stdout.includes('"id":2')) {
          clearTimeout(t);
          resolve();
        }
      });
    });
    child.kill();
    const lines = stdout.trim().split('\n');
    for (const line of lines) expect(() => JSON.parse(line)).not.toThrow();
    expect(stderr).toContain('[mcp-audit]');
    const call = lines.map((l) => JSON.parse(l)).find((m) => m.id === 2);
    expect(call.result.isError).toBe(true);
  }, 20000);
});
