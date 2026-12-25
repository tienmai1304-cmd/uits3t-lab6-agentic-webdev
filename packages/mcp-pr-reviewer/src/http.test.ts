import { request as httpRequest } from 'node:http';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { startReviewServer, type RunningServer } from './http.ts';

let server: RunningServer;
beforeAll(async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  server = await startReviewServer('.');
});
afterAll(async () => {
  await server.close();
  vi.restoreAllMocks();
});

const VERSION = { 'MCP-Protocol-Version': '2025-11-25' };
const rpc = (method: string, params: object = {}) => ({ jsonrpc: '2.0', id: 1, method, params });
const initialize = rpc('initialize', { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 't', version: '1' } });
const post = (body: unknown, headers: Record<string, string> = {}) =>
  fetch(server.url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

describe('POST /mcp', () => {
  it('403 for a foreign Origin, whatever else is right', async () => {
    for (const origin of ['https://evil.example', 'http://localhost.evil.example', 'null']) {
      expect((await post(rpc('ping'), { ...VERSION, Origin: origin })).status, origin).toBe(403);
    }
  });

  it('403 for a foreign Host header: a rebound DNS name points at this machine', async () => {
    const status = await new Promise((resolve, reject) => {
      const req = httpRequest(server.url, { method: 'POST', headers: { Host: 'evil.example' } }, (res) => {
        res.resume();
        resolve(res.statusCode);
      });
      req.on('error', reject);
      req.end('{}');
    });
    expect(status).toBe(403);
  });

  it('400 without a protocol version, or with an unknown one', async () => {
    expect((await post(rpc('tools/list'))).status).toBe(400);
    const unknown = await post(rpc('tools/list'), { 'MCP-Protocol-Version': '1999-01-01' });
    expect(unknown.status).toBe(400);
    expect((await unknown.json()).error.message).toContain('2025-11-25');
  });

  it('400 for a body that is not JSON', async () => {
    expect((await post('{oops', VERSION)).status).toBe(400);
  });

  it('413 for a body over 1 MiB', async () => {
    expect((await post({ ...rpc('ping'), pad: 'x'.repeat(1024 * 1024) }, VERSION)).status).toBe(413);
  });

  it('200 for initialize without the header, and for a request with it, also from a localhost page', async () => {
    const first = await post(initialize);
    expect(first.status).toBe(200);
    expect(first.headers.get('mcp-session-id')).toBeNull();
    expect(await first.text()).toContain('mcp-pr-reviewer');
    expect((await post(rpc('ping'), { ...VERSION, Origin: 'http://localhost:5173' })).status).toBe(200);
  });

  it('an unknown method is refused with -32601', async () => {
    const res = await post(rpc('tools/delete_everything'), VERSION);
    expect(await res.text()).toContain('-32601');
  });
});

it('GET and DELETE are 405, other paths 404', async () => {
  for (const method of ['GET', 'DELETE']) {
    const res = await fetch(server.url, { method, headers: VERSION });
    expect([res.status, res.headers.get('allow')]).toEqual([405, 'POST']);
  }
  expect((await fetch(new URL('/', server.url), { method: 'POST', body: '{}' })).status).toBe(404);
});

it('the official client can connect: it sends the header by itself', async () => {
  const client = new Client({ name: 'test', version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(server.url));
  expect(client.getServerVersion()?.name).toBe('mcp-pr-reviewer');
  await client.close();
});
