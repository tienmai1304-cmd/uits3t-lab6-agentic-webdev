import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { startHttpServer } from './http.ts';

const FIXTURES = fileURLToPath(new URL('../fixtures', import.meta.url));
let server: Server;
let url: string;

const init = {
  jsonrpc: '2.0',
  id: 1,
  method: 'initialize',
  params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } },
};
const headers = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' };

describe('Streamable HTTP transport security', () => {
  beforeAll(async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    server = await startHttpServer(FIXTURES, 0);
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/mcp`;
  });
  afterAll(() => {
    server.close();
    vi.restoreAllMocks();
  });

  it('binds to loopback only', () => {
    expect((server.address() as AddressInfo).address).toBe('127.0.0.1');
  });

  it('rejects a foreign Origin with HTTP 403', async () => {
    const res = await fetch(url, { method: 'POST', headers: { ...headers, Origin: 'https://evil.example' }, body: JSON.stringify(init) });
    expect(res.status).toBe(403);
  });

  it('refuses a body over 1 MiB', async () => {
    const res = await fetch(url, { method: 'POST', headers, body: JSON.stringify({ ...init, pad: 'x'.repeat(1024 * 1024) }) });
    expect(res.status).toBe(400);
  });

  it('accepts a localhost Origin and answers initialize', async () => {
    const res = await fetch(url, { method: 'POST', headers: { ...headers, Origin: 'http://localhost:5173' }, body: JSON.stringify(init) });
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('mcp-audit-server');
  });
});
